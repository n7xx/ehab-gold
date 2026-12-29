import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";

const RegSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(24),
  password: z.string().min(6).max(100),
  marketingConsent: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RegSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  const db = getDb();
  const exists = db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)").get(parsed.data.email);
  if (exists) {
    return NextResponse.json({ code: "EMAIL_EXISTS", messageAr: "هذا البريد مسجل بالفعل." }, { status: 409 });
  }
  const id = newId("usr");
  db.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
     VALUES (?, ?, ?, ?, ?, 'customer', 'ar', ?, ?)`
  ).run(id, parsed.data.email, parsed.data.phone, parsed.data.fullName, hashPassword(parsed.data.password), parsed.data.marketingConsent ? 1 : 0, nowIso());

  const sess = createSession(id, req.headers.get("user-agent") ?? undefined);
  const res = NextResponse.json({ ok: true, user: { id, email: parsed.data.email, fullName: parsed.data.fullName, role: "customer" } }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, sess.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  return res;
}
