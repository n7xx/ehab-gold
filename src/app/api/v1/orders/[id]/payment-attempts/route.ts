import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { processPaymentWebhook } from "@/lib/store-service";
import { paymentSimulatorAllowed } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";

const AttemptSchema = z.object({
  idempotencyKey: z.string().min(6).max(100),
  outcome: z.enum(["success", "pending", "fail", "cancel", "duplicate_webhook", "timeout"]).default("success"),
});

async function POST_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = AttemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }

  if (!paymentSimulatorAllowed()) {
    return NextResponse.json(
      {
        code: "PAYMENT_NOT_CONFIGURED",
        messageAr: "الدفع الإلكتروني غير مفعّل حاليًا. تواصل مع الفرع لإتمام الدفع.",
        messageEn: "Online payment is not configured yet. Contact the branch to complete payment.",
      },
      { status: 503 }
    );
  }

  const db = getDb();
  const order = toPlain<{
    id: string;
    owner_token: string;
    user_id: string | null;
    remaining_due_minor: number;
    currency: string;
    payment_status: string;
    status: string;
    invoice_number: string | null;
  }>(db.prepare("SELECT * FROM orders WHERE id = ?").get(id));
  if (!order) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  const owner = await getOwnerToken();
  const user = await getSessionUser();
  if (owner !== order.owner_token && !(user && (user.id === order.user_id || user.role === "admin"))) {
    return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  }

  // Idempotency check: same key returns exact previous result without charging twice!
  const existingAttempt = toPlain<{
    id: string;
    status: string;
    provider_reference: string | null;
  }>(db.prepare("SELECT * FROM payment_attempts WHERE idempotency_key = ?").get(parsed.data.idempotencyKey));
  if (existingAttempt) {
    const refreshed = toPlain<{ status: string; payment_status: string; invoice_number: string | null }>(
      db.prepare("SELECT status, payment_status, invoice_number FROM orders WHERE id = ?").get(order.id)
    );
    return NextResponse.json({
      idempotentReplay: true,
      attemptId: existingAttempt.id,
      attemptStatus: existingAttempt.status,
      providerReference: existingAttempt.provider_reference,
      orderStatus: refreshed?.status,
      paymentStatus: refreshed?.payment_status,
      invoiceNumber: refreshed?.invoice_number,
    });
  }

  // Prevent starting a second attempt while previous attempt is still pending/unreconciled!
  if (order.payment_status === "pending" && parsed.data.outcome !== "success") {
    return NextResponse.json(
      {
        code: "PAYMENT_PENDING",
        messageAr: "بنتأكد من البنك للعملية السابقة. ما تدفعش مرة تانية قبل إتمام المراجعة.",
        messageEn: "A previous payment attempt is still being verified. Do not pay again yet.",
      },
      { status: 409 }
    );
  }

  const attemptId = newId("pay");
  const providerRef = `SIM-${Date.now().toString().slice(-8)}`;
  const now = nowIso();

  db.prepare(
    `INSERT INTO payment_attempts (id, order_id, idempotency_key, provider, amount_minor, currency, status, provider_reference, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
  ).run(attemptId, order.id, parsed.data.idempotencyKey, "simulator", order.remaining_due_minor, order.currency, providerRef, now, now);

  // Local Payment Simulator Outcomes (Real payments disabled in Demo Mode!)
  if (parsed.data.outcome === "success" || parsed.data.outcome === "duplicate_webhook") {
    const evtId = `evt_${parsed.data.idempotencyKey}_cap`;
    const r1 = processPaymentWebhook({
      provider: "simulator",
      providerEventId: evtId,
      orderId: order.id,
      attemptId,
      eventType: "payment.captured",
      amountMinor: order.remaining_due_minor,
      currency: order.currency,
      payload: { simulated: true, mode: parsed.data.outcome },
    });
    if (parsed.data.outcome === "duplicate_webhook") {
      // Deliberately fire duplicate webhook to prove single charge/order effect!
      processPaymentWebhook({
        provider: "simulator",
        providerEventId: evtId,
        orderId: order.id,
        attemptId,
        eventType: "payment.captured",
        amountMinor: order.remaining_due_minor,
        currency: order.currency,
        payload: { simulated: true, duplicateReplay: true },
      });
    }
    return NextResponse.json({
      attemptId,
      providerReference: providerRef,
      redirectTo: r1.needsReview ? "pending" : "confirmation",
      ...r1,
    });
  }

  if (parsed.data.outcome === "pending" || parsed.data.outcome === "timeout") {
    const r = processPaymentWebhook({
      provider: "simulator",
      providerEventId: `evt_${parsed.data.idempotencyKey}_pnd`,
      orderId: order.id,
      attemptId,
      eventType: "payment.pending",
      amountMinor: order.remaining_due_minor,
      currency: order.currency,
    });
    return NextResponse.json({ attemptId, providerReference: providerRef, redirectTo: "pending", ...r });
  }

  if (parsed.data.outcome === "fail") {
    const r = processPaymentWebhook({
      provider: "simulator",
      providerEventId: `evt_${parsed.data.idempotencyKey}_fail`,
      orderId: order.id,
      attemptId,
      eventType: "payment.failed",
      amountMinor: order.remaining_due_minor,
      currency: order.currency,
    });
    return NextResponse.json({ attemptId, providerReference: providerRef, redirectTo: "failed", ...r });
  }

  const r = processPaymentWebhook({
    provider: "simulator",
    providerEventId: `evt_${parsed.data.idempotencyKey}_can`,
    orderId: order.id,
    attemptId,
    eventType: "payment.cancelled",
    amountMinor: order.remaining_due_minor,
    currency: order.currency,
  });
  return NextResponse.json({ attemptId, providerReference: providerRef, redirectTo: "cancelled", ...r });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
