import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getShareView } from "@/lib/store-service";
import { getDb, newId, nowIso, toPlain } from "@/lib/db";
import { getOwnerToken } from "@/lib/auth";
import { durableMutation, durableRead } from "@/lib/pg-sync";

async function GET_handler(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const view = getShareView(token);
  if (view.status === "not_found") {
    return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  }
  if (view.status === "revoked") {
    return NextResponse.json({ code: "LINK_REVOKED", messageAr: "تم إلغاء رابط المشاركة من قِبل المالك.", messageEn: "This share link was revoked by its owner." }, { status: 410 });
  }
  if (view.status === "expired") {
    return NextResponse.json({ code: "LINK_EXPIRED", messageAr: "انتهت صلاحية رابط المشاركة.", messageEn: "This share link has expired." }, { status: 410 });
  }
  return NextResponse.json(view);
}

const VoteSchema = z.object({
  itemId: z.string().min(1),
  voterName: z.string().min(1).max(60),
  note: z.string().max(240).optional(),
});

async function POST_handler(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = VoteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });

  const db = getDb();
  const st = toPlain<{ revoked: number; allow_voting: number; expires_at: string }>(
    db.prepare("SELECT revoked, allow_voting, expires_at FROM share_tokens WHERE token = ?").get(token)
  );
  if (!st || st.revoked || new Date(st.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ code: "LINK_UNAVAILABLE" }, { status: 410 });
  }
  if (!st.allow_voting) {
    return NextResponse.json({ code: "VOTING_DISABLED" }, { status: 403 });
  }
  db.prepare(
    "INSERT INTO share_votes (id, share_token, item_id, voter_name, vote, note, created_at) VALUES (?, ?, ?, ?, 'favorite', ?, ?)"
  ).run(newId("vot"), token, parsed.data.itemId, parsed.data.voterName, parsed.data.note ?? null, nowIso());
  return NextResponse.json({ ok: true });
}

async function DELETE_handler(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const owner = await getOwnerToken();
  const db = getDb();
  const st = toPlain<{ owner_token: string }>(
    db.prepare("SELECT owner_token FROM share_tokens WHERE token = ?").get(token)
  );
  if (!st) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (st.owner_token !== owner) {
    return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  }
  db.prepare("UPDATE share_tokens SET revoked = 1 WHERE token = ?").run(token);
  return NextResponse.json({ ok: true, revoked: true });
}

export async function DELETE(...args: Parameters<typeof DELETE_handler>) {
  return durableMutation(() => DELETE_handler(...args));
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
