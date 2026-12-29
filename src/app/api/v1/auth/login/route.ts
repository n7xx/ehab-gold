import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, toPlain } from "@/lib/db";
import { createSession, SESSION_COOKIE, verifyPassword } from "@/lib/auth";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", messageAr: "أدخل بريدًا إلكترونيًا وكلمة مرور صالحة." }, { status: 422 });
  }
  const db = getDb();
  const user = toPlain<{ id: string; email: string; full_name: string; password_hash: string; role: string }>(
    db.prepare("SELECT id, email, full_name, password_hash, role FROM users WHERE LOWER(email) = LOWER(?)").get(parsed.data.email)
  );
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return NextResponse.json({ code: "INVALID_CREDENTIALS", messageAr: "بيانات الدخول غير صحيحة.", messageEn: "Invalid credentials." }, { status: 401 });
  }
  const sess = createSession(user.id, req.headers.get("user-agent") ?? undefined);
  const res = NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
  });
  res.cookies.set(SESSION_COOKIE, sess.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 86400,
  });
  return res;
}
