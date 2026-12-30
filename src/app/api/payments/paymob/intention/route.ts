import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import {
  PaymobApiError,
  PaymobConfigError,
  createPaymobIntention,
  getPaymobConfig,
  splitContactName,
} from "@/services/payments";
import { durableMutation, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

/**
 * POST /api/payments/paymob/intention
 * Creates a Paymob Sandbox intention for an existing order and returns the
 * Unified Checkout URL. Amount/currency always come from the stored order,
 * never from the client. Test mode only; live config is refused upstream.
 */
const BodySchema = z.object({
  orderId: z.string().min(3).max(120),
  idempotencyKey: z.string().min(6).max(100).optional(),
  market: z.string().regex(/^[a-z]{2}$/).default("eg"),
  locale: z.enum(["ar", "en"]).default("ar"),
});

interface OrderRow {
  id: string;
  order_number: string;
  owner_token: string;
  user_id: string | null;
  currency: string;
  status: string;
  payment_status: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  shipping_address_json: string | null;
  remaining_due_minor: number;
}

function billingFromOrder(order: OrderRow) {
  const { firstName, lastName } = splitContactName(order.contact_name);
  let address: Record<string, unknown> = {};
  try {
    address = order.shipping_address_json ? JSON.parse(order.shipping_address_json) : {};
  } catch {
    address = {};
  }
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = address[k];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "NA";
  };
  return {
    first_name: firstName,
    last_name: lastName,
    phone_number: order.contact_phone,
    email: order.contact_email ?? "NA",
    street: pick("street", "address", "line1"),
    building: pick("building"),
    floor: pick("floor"),
    apartment: pick("apartment", "flat"),
    city: pick("city"),
    country: "EGY",
    state: pick("state", "governorate", "city"),
  };
}

async function POST_handler(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ code: "FORBIDDEN_ORIGIN" }, { status: 403 });
  }
  const limit = rateLimit(`paymob-intention:${clientIp(req)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "VALIDATION_ERROR", details: parsed.error.flatten() },
      { status: 422 }
    );
  }
  const { orderId, market, locale } = parsed.data;
  const idempotencyKey = parsed.data.idempotencyKey ?? `paymob_${newId("idem")}`;

  let config;
  try {
    config = getPaymobConfig(process.env, new URL(req.url).origin);
  } catch (err) {
    if (err instanceof PaymobConfigError) {
      return NextResponse.json(
        {
          code: err.code,
          messageAr: "الدفع التجريبي عبر Paymob غير مهيأ بعد. لم يتم خصم أي مبلغ.",
          missing: err.missing,
        },
        { status: 503 }
      );
    }
    throw err;
  }

  const db = getDb();
  const order = toPlain<OrderRow>(
    db.prepare("SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1").get(orderId, orderId)
  );
  if (!order) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  const owner = await getOwnerToken();
  const user = await getSessionUser();
  const isStaff = user && ["admin", "sales", "finance"].includes(user.role);
  if (owner !== order.owner_token && !(user && (user.id === order.user_id || isStaff))) {
    return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  }

  if (order.currency !== "EGP") {
    return NextResponse.json({ code: "CURRENCY_NOT_SUPPORTED" }, { status: 422 });
  }
  if (order.payment_status === "captured") {
    return NextResponse.json({ code: "ALREADY_PAID" }, { status: 409 });
  }
  if (!Number.isInteger(order.remaining_due_minor) || order.remaining_due_minor <= 0) {
    return NextResponse.json({ code: "NOTHING_DUE" }, { status: 409 });
  }

  // Idempotent replay: same key returns the existing attempt. The Paymob
  // client_secret is single-use and is never stored, so a replay cannot
  // rebuild a checkout URL; the client must start a new attempt instead.
  const existing = toPlain<{ id: string; order_id: string; status: string }>(
    db.prepare("SELECT id, order_id, status FROM payment_attempts WHERE idempotency_key = ?").get(idempotencyKey)
  );
  if (existing) {
    if (existing.order_id !== order.id) {
      return NextResponse.json({ code: "IDEMPOTENCY_KEY_CONFLICT" }, { status: 409 });
    }
    return NextResponse.json({
      idempotentReplay: true,
      attemptId: existing.id,
      attemptStatus: existing.status,
      checkoutUrl: null,
      messageAr: "محاولة الدفع دي اتعملت قبل كده. ابدأ محاولة جديدة لو محتاج رابط دفع جديد.",
    });
  }

  const attemptId = newId("pay");
  const now = nowIso();
  db.prepare(
    `INSERT INTO payment_attempts (id, order_id, idempotency_key, provider, amount_minor, currency, status, provider_reference, created_at, updated_at)
     VALUES (?, ?, ?, 'paymob', ?, 'EGP', 'pending', NULL, ?, ?)`
  ).run(attemptId, order.id, idempotencyKey, order.remaining_due_minor, now, now);

  try {
    const intention = await createPaymobIntention(config, {
      amountCents: order.remaining_due_minor,
      currency: "EGP",
      specialReference: attemptId,
      billingData: billingFromOrder(order),
      notificationUrl: config.notificationUrl,
      redirectionUrl:
        `${config.appUrl}/${market}/${locale}/payment/processing` +
        `?orderId=${encodeURIComponent(order.id)}`,
      itemName: `Ehab Gold order ${order.order_number}`,
      extras: { order_id: order.id, order_number: order.order_number, attempt_id: attemptId },
    });

    db.prepare(
      "UPDATE payment_attempts SET provider_reference = ?, updated_at = ? WHERE id = ?"
    ).run(intention.intentionOrderId ?? intention.id, nowIso(), attemptId);
    db.prepare(
      "UPDATE orders SET payment_status = 'pending', updated_at = ? WHERE id = ? AND payment_status != 'captured'"
    ).run(nowIso(), order.id);

    return NextResponse.json({
      attemptId,
      orderId: order.id,
      orderNumber: order.order_number,
      amountMinor: order.remaining_due_minor,
      currency: "EGP",
      mode: "test",
      sandbox: true,
      checkoutUrl: intention.checkoutUrl,
      webhookUnreachable: config.webhookUnreachable,
      messageAr: "وضع تجريبي — لن يتم خصم أي أموال حقيقية",
    });
  } catch (err) {
    db.prepare(
      "UPDATE payment_attempts SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?"
    ).run("Paymob Sandbox intention creation failed", nowIso(), attemptId);
    if (err instanceof PaymobApiError) {
      return NextResponse.json(
        { code: "PAYMOB_INTENTION_FAILED", messageAr: "تعذر بدء الدفع التجريبي. لم يتم خصم أي مبلغ." },
        { status: 502 }
      );
    }
    throw err;
  }
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), { refreshTables: PAYMENT_REFRESH_TABLES });
}
