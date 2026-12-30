import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, toPlain } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";

/**
 * UX-049/074: order tracking by reference + phone over POST, so the phone
 * never travels in a URL (logs/history/analytics). Wrong phone and unknown
 * reference return the same generic 404, and only status fields are exposed:
 * no name, phone, address, or payment details.
 */
const BodySchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  phone: z.string().trim().min(8).max(24),
});

async function POST_handler(req: NextRequest) {
  const limit = rateLimit(`track:${clientIp(req)}`, 10, 5 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        code: "RATE_LIMITED",
        messageAr: "محاولات كتير في وقت قصير. استنى دقيقة وحاول تاني.",
        messageEn: "Too many attempts in a short time. Wait a minute and try again.",
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        messageAr: "اكتب رقم الطلب ورقم الهاتف المسجل معاه.",
        messageEn: "Enter the order number and the phone registered with it.",
      },
      { status: 422 }
    );
  }
  const order = toPlain<Record<string, unknown>>(
    getDb()
      .prepare(
        `SELECT o.order_number, o.status, o.payment_status, o.total_minor, o.currency,
                o.fulfillment_method, o.contact_phone, o.created_at, o.updated_at,
                b.name_ar AS branch_name_ar, b.name_en AS branch_name_en
         FROM orders o JOIN branches b ON b.id = o.branch_id
         WHERE UPPER(o.order_number) = UPPER(?) LIMIT 1`
      )
      .get(parsed.data.orderNumber)
  );
  const phoneDigits = parsed.data.phone.replace(/\D/g, "");
  const orderDigits = String(order?.contact_phone ?? "").replace(/\D/g, "");
  const phoneMatch =
    phoneDigits.length >= 8 && orderDigits.length >= 8 &&
    orderDigits.slice(-9) === phoneDigits.slice(-9);
  if (!order || !phoneMatch) {
    return NextResponse.json(
      {
        code: "NOT_FOUND",
        messageAr: "مش لاقيين طلب بالرقم والهاتف دول. راجع الرقم من رسالة التأكيد أو الفاتورة، وتأكد إن الهاتف هو المسجل مع الطلب.",
        messageEn: "No order matches that number and phone. Check the number on your confirmation or invoice, and that the phone is the one registered with the order.",
      },
      { status: 404 }
    );
  }
  return NextResponse.json({
    order: {
      order_number: order.order_number,
      status: order.status,
      payment_status: order.payment_status,
      total_minor: order.total_minor,
      currency: order.currency,
      fulfillment_method: order.fulfillment_method,
      created_at: order.created_at,
      updated_at: order.updated_at ?? order.created_at,
      branch_name_ar: order.branch_name_ar,
      branch_name_en: order.branch_name_en,
    },
  });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
