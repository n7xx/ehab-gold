import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, toPlainList } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { durableMutation, durableRead } from "@/lib/pg-sync";
export const dynamic = "force-dynamic";
async function ownerKey() {
  const user = await getSessionUser().catch(() => null);
  if (user) return { key: `user:${user.id}`, setCookie: null as string | null };
  let owner = await getOwnerToken();
  let setCookie: string | null = null;
  if (!owner) { owner = generateOwnerToken(); setCookie = owner; }
  return { key: owner, setCookie };
}
function list(key: string) {
  const db = getDb();
  let wl = toPlain<{ id: string }>(db.prepare("SELECT id FROM wishlists WHERE owner_token = ?").get(key));
  if (!wl) {
    const id = newId("wsh");
    db.prepare("INSERT INTO wishlists (id, owner_token, name, created_at) VALUES (?, ?, 'default', ?)").run(id, key, nowIso());
    wl = { id };
  }
  const items = toPlainList(db.prepare("SELECT wi.id, wi.product_id, wi.variant_id, wi.created_at FROM wishlist_items wi WHERE wi.wishlist_id = ? ORDER BY wi.created_at DESC").all(wl.id));
  return { wishlistId: wl.id, items };
}
async function GET_handler() {
  const { key, setCookie } = await ownerKey();
  const res = NextResponse.json(list(key));
  if (setCookie) res.cookies.set(OWNER_COOKIE, setCookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
async function POST_handler(req: NextRequest) {
  const parsed = z.object({ productId: z.string().min(1), variantId: z.string().optional() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const db = getDb();
  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(parsed.data.productId);
  if (!product) return NextResponse.json({ code: "PRODUCT_NOT_FOUND" }, { status: 404 });
  const { key, setCookie } = await ownerKey();
  const { wishlistId } = list(key);
  const id = newId("wsi");
  db.prepare("INSERT OR IGNORE INTO wishlist_items (id, wishlist_id, product_id, variant_id, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, wishlistId, parsed.data.productId, parsed.data.variantId ?? null, nowIso());
  const res = NextResponse.json(list(key), { status: 201 });
  if (setCookie) res.cookies.set(OWNER_COOKIE, setCookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
export async function GET() { return durableRead(() => GET_handler()); }
export async function POST(req: NextRequest) { return durableMutation(() => POST_handler(req)); }
