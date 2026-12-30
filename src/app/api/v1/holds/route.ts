import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAtomicHold } from "@/lib/store-service";
import { getDb, nowIso } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, OWNER_COOKIE } from "@/lib/auth";
import { durableMutation } from "@/lib/pg-sync";

const HoldSchema = z.object({
  unitIds: z.array(z.string().min(1)).min(1),
  quoteId: z.string().optional(),
  ttlSeconds: z.number().int().min(30).max(1800).optional(),
});

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = HoldSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  let owner = await getOwnerToken();
  let setCookie = false;
  if (!owner) {
    owner = generateOwnerToken();
    setCookie = true;
  }
  const result = createAtomicHold({ ownerToken: owner, ...parsed.data });
  if (!result.ok) {
    return NextResponse.json(result, { status: 409 });
  }
  const res = NextResponse.json(result, { status: 201 });
  if (setCookie) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

async function DELETE_handler(req: NextRequest) {
  const holdId = req.nextUrl.searchParams.get("holdId");
  if (!holdId) {
    return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  }
  const owner = await getOwnerToken();
  if (!owner) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const db = getDb();
  const now = nowIso();
  const hold = db
    .prepare("SELECT id FROM holds WHERE id = ? AND owner_token = ? AND status = 'active'")
    .get(holdId, owner);
  if (!hold) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  db.prepare("UPDATE holds SET status = 'released' WHERE id = ? AND owner_token = ? AND status = 'active'").run(holdId, owner);
  db.prepare(
    "UPDATE inventory_units SET status = 'available', hold_id = NULL, hold_expires_at = NULL, updated_at = ? WHERE hold_id = ? AND status = 'held'"
  ).run(now, holdId);
  return NextResponse.json({ ok: true });
}

export async function DELETE(...args: Parameters<typeof DELETE_handler>) {
  return durableMutation(() => DELETE_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
