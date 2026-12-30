import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";
import { resetPasswordWithToken } from "@/lib/password-reset";

const ResetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(10).max(200),
});

async function POST_handler(req: NextRequest) {
  if (!assertSameOrigin(req)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const limit = rateLimit(`reset:${clientIp(req)}`, 10, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", messageAr: "محاولات كتيرة. استنى شوية وحاول تاني.", messageEn: "Too many attempts. Wait a bit and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const body = await req.json().catch(() => null);
  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        messageAr: "كلمة المرور لازم تكون 10 أحرف على الأقل.",
        messageEn: "Password must be at least 10 characters.",
      },
      { status: 422 },
    );
  }
  const result = resetPasswordWithToken(parsed.data.token, parsed.data.password);
  if (!result.ok) {
    // One generic error for unknown / expired / already-used links.
    return NextResponse.json(
      {
        code: result.code,
        messageAr: "رابط إعادة التعيين غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا من صفحة حسابك.",
        messageEn: "This reset link is invalid or has expired. Request a new one from your account page.",
      },
      { status: 400 },
    );
  }
  return NextResponse.json({
    ok: true,
    messageAr: "تم تعيين كلمة المرور الجديدة. سجّل دخولك بها، وتم تسجيل خروج كل الجلسات السابقة.",
    messageEn: "Your new password is set. Sign in with it; all previous sessions were signed out.",
  });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), {
    refreshTables: ["users", "password_reset_tokens", "sessions"],
  });
}
