import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlainList } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { durableMutation, durableRead } from "@/lib/pg-sync";

const SaveSchema = z.object({
  title: z.string().min(1).max(120),
  budgetEgp: z.number().min(0).max(50000000),
  tasteTag: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string(),
      variantId: z.string().optional(),
      slug: z.string(),
      nameAr: z.string(),
      nameEn: z.string(),
      imageUrl: z.string(),
      karat: z.number(),
      categorySlug: z.string(),
    })
  ).min(1),
  createShareLink: z.boolean().optional(),
  hidePrices: z.boolean().optional(),
  allowVoting: z.boolean().optional(),
  expiresInDays: z.number().optional(),
});

async function GET_handler() {
  const owner = await getOwnerToken();
  if (!owner) return NextResponse.json({ sets: [] });
  const db = getDb();
  const sets = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT * FROM bridal_sets WHERE owner_token = ? ORDER BY created_at DESC").all(owner)
  ).map((s) => ({
    ...s,
    items: JSON.parse(String(s.items_json || "[]")),
    shareTokens: toPlainList<Record<string, unknown>>(
      db.prepare("SELECT token, hide_prices, allow_voting, revoked, expires_at FROM share_tokens WHERE resource_id = ?").all(String(s.id))
    ),
  }));
  return NextResponse.json({ sets });
}

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  let owner = await getOwnerToken();
  let setCookie = false;
  if (!owner) {
    owner = generateOwnerToken();
    setCookie = true;
  }
  const user = await getSessionUser();
  const db = getDb();
  const setId = newId("bset");
  const now = nowIso();

  db.prepare(
    `INSERT INTO bridal_sets (id, owner_token, user_id, title, budget_minor, taste_tag, items_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    setId,
    owner,
    user?.id ?? null,
    parsed.data.title,
    Math.round(parsed.data.budgetEgp * 100),
    parsed.data.tasteTag ?? "classic",
    JSON.stringify(parsed.data.items),
    now,
    now
  );

  let shareToken: string | null = null;
  let expiresAt: string | null = null;
  if (parsed.data.createShareLink) {
    shareToken = crypto.randomBytes(16).toString("hex");
    const expiresInDays = [1, 7, 30].includes(parsed.data.expiresInDays ?? 7) ? parsed.data.expiresInDays! : 7;
    expiresAt = new Date(Date.now() + expiresInDays * 86400000).toISOString();
    db.prepare(
      `INSERT INTO share_tokens (token, resource_type, resource_id, owner_token, hide_prices, allow_voting, revoked, expires_at, created_at)
       VALUES (?, 'bridal_set', ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      shareToken,
      setId,
      owner,
      parsed.data.hidePrices !== false ? 1 : 0,
      parsed.data.allowVoting !== false ? 1 : 0,
      expiresAt,
      now
    );
  }

  const res = NextResponse.json({ ok: true, id: setId, shareToken, expiresAt, hidePrices: parsed.data.hidePrices !== false, allowVoting: parsed.data.allowVoting !== false }, { status: 201 });
  if (setCookie) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
