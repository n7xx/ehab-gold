import { NextRequest, NextResponse } from "next/server";
import { ensurePostgresLoaded, flushPostgresNow } from "@/lib/pg-sync";
import { z } from "zod";
import { getDb, newId, nowIso } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";
import { appBaseUrl } from "@/lib/email/smtp-config";
import { deliverEmail, enqueueEmail } from "@/lib/email/outbox";
import { normalizeEmailLocale } from "@/lib/email/templates";

const RegSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(24),
  password: z.string().min(10).max(128),
  marketingConsent: z.boolean().optional(),
  locale: z.enum(["ar", "en"]).optional(),
});

async function POST_handler(req: NextRequest) {
  await ensurePostgresLoaded().catch(() => undefined);
  if (!assertSameOrigin(req)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const limit = rateLimit(`register:${clientIp(req)}`, 5, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await req.json().catch(() => null);
  const parsed = RegSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  const db = getDb();
  const exists = db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)").get(parsed.data.email.trim().toLowerCase());
  if (exists) {
    return NextResponse.json({ code: "EMAIL_EXISTS", messageAr: "هذا البريد مسجل بالفعل." }, { status: 409 });
  }
  const id = newId("usr");
  db.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
     VALUES (?, ?, ?, ?, ?, 'customer', 'ar', ?, ?)`
  ).run(id, parsed.data.email.trim().toLowerCase(), parsed.data.phone, parsed.data.fullName, hashPassword(parsed.data.password), parsed.data.marketingConsent ? 1 : 0, nowIso());

  const locale = normalizeEmailLocale(parsed.data.locale);
  const welcome = enqueueEmail({
    to: parsed.data.email.trim().toLowerCase(),
    template: "welcome",
    locale,
    userId: id,
    dedupeKey: `welcome:${id}`,
    data: {
      fullName: parsed.data.fullName,
      accountUrl: `${appBaseUrl()}/eg/${locale}/account`,
    },
  });
  await flushPostgresNow().catch(() => undefined);
  // Best effort: a mail problem never blocks registration; the honest
  // status stays in email_outbox.
  if (welcome) await deliverEmail(welcome.id);
  const sess = createSession(id, req.headers.get("user-agent") ?? undefined);
  const res = NextResponse.json({ ok: true, user: { id, email: parsed.data.email.trim().toLowerCase(), fullName: parsed.data.fullName, role: "customer" } }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, sess.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86400 });
  return res;
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
