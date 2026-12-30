import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/store-service";
import { durableMutation } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";
const KEY = "admin_setup_token";
function sha(v: string) { return crypto.createHash("sha256").update(v).digest("hex"); }

/** Request a single-use owner setup link. Requires ADMIN_SETUP_SECRET header. */
async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  if (body.action === "request") {
    const secret = process.env.ADMIN_SETUP_SECRET;
    if (!secret) return NextResponse.json({ code: "SETUP_NOT_CONFIGURED" }, { status: 503 });
    const given = req.headers.get("x-admin-setup-secret") ?? "";
    if (given.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
      return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
    }
    const token = crypto.randomBytes(32).toString("base64url");
    setSetting(KEY, { hash: sha(token), expiresAt: Date.now() + 30 * 60_000, used: false });
    const base = process.env.APP_URL ?? new URL(req.url).origin;
    return NextResponse.json({ setupUrl: `${base}/admin/setup?token=${token}`, expiresInMinutes: 30, username: "ehabgold_admin" });
  }
  if (body.action === "complete") {
    const rec = getSetting<{ hash: string; expiresAt: number; used: boolean } | null>(KEY, null);
    if (!rec || rec.used || rec.expiresAt < Date.now() || sha(String(body.token ?? "")) !== rec.hash) {
      return NextResponse.json({ code: "INVALID_OR_EXPIRED_TOKEN" }, { status: 400 });
    }
    const pw = String(body.password ?? "");
    if (pw.length < 14 || pw !== body.confirmPassword) {
      return NextResponse.json({ code: "PASSWORD_POLICY", messageAr: "كلمة السر 14 حرفا على الأقل وتطابق التأكيد." }, { status: 400 });
    }
    const db = getDb(); const now = new Date().toISOString();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get("ehabgold_admin@ehabgold.local") as { id: string } | undefined;
    if (existing) {
      db.prepare("UPDATE users SET password_hash = ?, role = 'admin' WHERE id = ?").run(hashPassword(pw), existing.id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(existing.id);
    } else {
      db.prepare("INSERT INTO users (id,email,phone,full_name,password_hash,role,locale,created_at) VALUES (?,?,?,?,?,'admin','ar',?)")
        .run(`usr_${crypto.randomBytes(8).toString("hex")}`, "ehabgold_admin@ehabgold.local", null, "ehabgold_admin", hashPassword(pw), now);
    }
    setSetting(KEY, { ...rec, used: true });
    return NextResponse.json({ ok: true, username: "ehabgold_admin", redirect: "/admin" });
  }
  return NextResponse.json({ code: "BAD_ACTION" }, { status: 400 });
}
export async function POST(...args: [NextRequest]) { return durableMutation(() => POST_handler(...args)); }
