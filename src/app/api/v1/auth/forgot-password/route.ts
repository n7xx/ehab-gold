import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { getDb, toPlain } from "@/lib/db";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import { durableMutation, flushPostgresNow } from "@/lib/pg-sync";
import { appBaseUrl, getSmtpConfig } from "@/lib/email/smtp-config";
import { deliverEmail, enqueueEmail } from "@/lib/email/outbox";
import { normalizeEmailLocale } from "@/lib/email/templates";
import {
  issuePasswordResetToken,
  PASSWORD_RESET_TTL_MINUTES,
} from "@/lib/password-reset";

const ForgotSchema = z.object({
  email: z.string().trim().min(3).max(254),
  locale: z.enum(["ar", "en"]).optional(),
  market: z.string().regex(/^[a-z]{2}$/).optional(),
});

/**
 * Always answers the same generic success (plus whether email delivery is
 * configured at all, which is global state, not account state) so the
 * endpoint cannot be used to enumerate registered emails.
 */
async function POST_handler(req: NextRequest) {
  if (!assertSameOrigin(req)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const ipLimit = rateLimit(`forgot:${clientIp(req)}`, 5, 15 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", messageAr: "محاولات كتيرة. استنى شوية وحاول تاني.", messageEn: "Too many attempts. Wait a bit and try again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }
  const body = await req.json().catch(() => null);
  const parsed = ForgotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  }
  const email = parsed.data.email.trim().toLowerCase();
  // Per-address limit as well, keyed by hash so raw emails stay out of logs.
  const emailKey = crypto.createHash("sha256").update(email).digest("hex").slice(0, 16);
  const emailLimit = rateLimit(`forgot-email:${emailKey}`, 3, 60 * 60_000);

  const { configured } = getSmtpConfig();
  const generic = NextResponse.json({ ok: true, emailConfigured: configured });
  if (!emailLimit.allowed) return generic;

  const user = toPlain<{ id: string; email: string; full_name: string; locale: string }>(
    getDb()
      .prepare("SELECT id, email, full_name, locale FROM users WHERE LOWER(email) = ?")
      .get(email),
  );
  if (!user) return generic;

  const locale = normalizeEmailLocale(parsed.data.locale ?? user.locale);
  const market = parsed.data.market ?? "eg";
  const accountUrl = `${appBaseUrl()}/${market}/${locale}/account`;

  if (!configured) {
    // Honest fallback: record that recovery was requested but no email
    // could be sent. No token is issued, so no unusable link exists.
    enqueueEmail({
      to: user.email,
      template: "password_reset",
      locale,
      userId: user.id,
      data: { fullName: user.full_name, accountUrl, expiresInMinutes: PASSWORD_RESET_TTL_MINUTES },
    });
    return generic;
  }

  const { token } = issuePasswordResetToken(user.id);
  const resetUrl = `${accountUrl}?reset_token=${encodeURIComponent(token)}`;
  const row = enqueueEmail({
    to: user.email,
    template: "password_reset",
    locale,
    userId: user.id,
    data: {
      fullName: user.full_name,
      accountUrl,
      resetUrl,
      expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
    },
  });
  // Persist token + outbox to PostgreSQL before the link leaves the
  // building, so the link works whichever instance serves the click.
  await flushPostgresNow().catch(() => undefined);
  if (row) await deliverEmail(row.id);
  return generic;
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), {
    refreshTables: ["users", "password_reset_tokens", "email_outbox"],
  });
}
