import { NextRequest, NextResponse } from "next/server";
import { ensurePostgresLoaded } from "@/lib/pg-sync";
import { z } from "zod";
import { getDb, toPlain } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";
import { loginIdentifierCandidates, normalizeLoginIdentifier } from "@/lib/login-identifier";

const LoginSchema = z
  .object({
    // `identifier` accepts a staff username (e.g. ehabgold_admin) or an
    // email address. `email` is kept for backward compatibility with
    // existing clients, and may also carry a bare username.
    identifier: z.string().trim().min(3).max(254).optional(),
    email: z.string().trim().min(3).max(254).optional(),
    password: z.string().min(4),
  })
  .refine((v) => Boolean(v.identifier || v.email), { message: "identifier required" });

const DUMMY_HASH = hashPassword("dummy-password-for-timing");

async function POST_handler(req: NextRequest) {
  await ensurePostgresLoaded().catch(() => undefined);
  if (!assertSameOrigin(req)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const limit = rateLimit(`login:${clientIp(req)}`, 10, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ code: "RATE_LIMITED", messageAr: "محاولات دخول كتيرة. استنى شوية وحاول تاني." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", messageAr: "أدخل اسم المستخدم أو البريد الإلكتروني وكلمة مرور صالحة." }, { status: 422 });
  }
  const identifier = normalizeLoginIdentifier(parsed.data.identifier ?? parsed.data.email ?? "");
  const candidates = loginIdentifierCandidates(identifier);
  const db = getDb();
  const user = toPlain<{ id: string; email: string; full_name: string; password_hash: string; role: string }>(
    db
      .prepare(
        `SELECT id, email, full_name, password_hash, role FROM users
         WHERE LOWER(email) IN (${candidates.map(() => "?").join(",")})
            OR (role <> 'customer' AND LOWER(full_name) = ?)
         LIMIT 1`
      )
      .get(...candidates, identifier)
  );
  const passwordOk = verifyPassword(parsed.data.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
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
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 86400,
  });
  return res;
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
