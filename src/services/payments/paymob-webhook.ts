/**
 * Paymob webhook processing (Sandbox).
 *
 * Order of operations is deliberate:
 * 1. Verify HMAC-SHA512 before trusting anything in the payload.
 * 2. Resolve our payment_attempt / order from the callback reference
 *    (special_reference = payment_attempt id, returned as merchant_order_id,
 *    with provider_reference = Paymob intention_order_id as a fallback).
 * 3. Verify amount (piasters), currency (EGP) and integration id against the
 *    stored attempt/order BEFORE any order update. A mismatch records an
 *    audit payment_event only and changes neither the order nor the attempt.
 * 4. Apply the state change through the existing processPaymentWebhook(),
 *    which deduplicates on (provider, provider_event_id) in payment_events,
 *    so Paymob retries are idempotent.
 *
 * The browser redirection_url is never consulted here.
 */
import { getDb, newId, nowIso, toPlain, withTx } from "@/lib/db";
import { processPaymentWebhook } from "@/lib/store-service";
import { verifyPaymobHmac, type PaymobTransactionObj } from "./paymob-hmac";

export interface PaymobWebhookResult {
  ok: boolean;
  httpStatus: number;
  code: string;
  duplicate?: boolean;
  needsReview?: boolean;
  orderStatus?: string;
  paymentStatus?: string;
  orderId?: string;
}

interface AttemptRow {
  id: string;
  order_id: string;
  amount_minor: number;
  currency: string;
  status: string;
  provider_reference: string | null;
}

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  remaining_due_minor: number;
  currency: string;
}

function merchantReference(obj: PaymobTransactionObj): string | null {
  const candidates: unknown[] = [
    obj.merchant_order_id,
    obj.order && typeof obj.order === "object" ? obj.order.merchant_order_id : null,
  ];
  for (const c of candidates) {
    if (c != null && String(c).trim() !== "") return String(c);
  }
  return null;
}

function paymobOrderId(obj: PaymobTransactionObj): string | null {
  if (obj.order && typeof obj.order === "object" && obj.order.id != null) {
    return String(obj.order.id);
  }
  if (typeof obj.order === "number" || typeof obj.order === "string") return String(obj.order);
  return null;
}

function resolveAttempt(obj: PaymobTransactionObj): AttemptRow | null {
  const db = getDb();
  const ref = merchantReference(obj);
  if (ref) {
    const byId = toPlain<AttemptRow>(
      db.prepare("SELECT * FROM payment_attempts WHERE id = ? AND provider = 'paymob'").get(ref)
    );
    if (byId) return byId;
  }
  const pOrderId = paymobOrderId(obj);
  if (pOrderId) {
    const byProviderRef = toPlain<AttemptRow>(
      db
        .prepare(
          "SELECT * FROM payment_attempts WHERE provider = 'paymob' AND provider_reference = ? ORDER BY created_at DESC LIMIT 1"
        )
        .get(pOrderId)
    );
    if (byProviderRef) return byProviderRef;
  }
  return null;
}

/** Audit-only event insert (no order/attempt mutation), deduplicated. */
function recordAuditEvent(params: {
  providerEventId: string;
  orderId: string;
  attemptId: string;
  eventType: string;
  payload: unknown;
}): boolean {
  return withTx((tx) => {
    const existing = tx
      .prepare("SELECT id FROM payment_events WHERE provider = 'paymob' AND provider_event_id = ?")
      .get(params.providerEventId);
    if (existing) return true;
    tx.prepare(
      `INSERT INTO payment_events (id, provider, provider_event_id, order_id, attempt_id, event_type, payload_json, created_at)
       VALUES (?, 'paymob', ?, ?, ?, ?, ?, ?)`
    ).run(
      newId("pevt"),
      params.providerEventId,
      params.orderId,
      params.attemptId,
      params.eventType,
      JSON.stringify(params.payload ?? {}),
      nowIso()
    );
    return false;
  });
}

export function processPaymobWebhook(params: {
  type?: unknown;
  obj: PaymobTransactionObj;
  receivedHmac: string | null | undefined;
  hmacSecret: string;
  integrationIds?: number[];
  /** "webhook" (server-to-server POST) or "response_callback" (signed GET
   * return). Both are HMAC-verified with the same field list; the signed
   * return is only a reconciliation fallback when the webhook is missed. */
  source?: "webhook" | "response_callback";
}): PaymobWebhookResult {
  const { obj } = params;

  if (!obj || typeof obj !== "object" || obj.id == null) {
    return { ok: false, httpStatus: 400, code: "PAYMOB_BAD_PAYLOAD" };
  }
  if (!verifyPaymobHmac(obj, params.receivedHmac, params.hmacSecret)) {
    return { ok: false, httpStatus: 401, code: "PAYMOB_HMAC_INVALID" };
  }

  const attempt = resolveAttempt(obj);
  if (!attempt) {
    return { ok: false, httpStatus: 404, code: "PAYMOB_ATTEMPT_NOT_FOUND" };
  }

  const db = getDb();
  const order = toPlain<OrderRow>(
    db.prepare("SELECT * FROM orders WHERE id = ?").get(attempt.order_id)
  );
  if (!order) {
    return { ok: false, httpStatus: 404, code: "PAYMOB_ORDER_NOT_FOUND" };
  }

  // Reference cross-check: if Paymob echoes a merchant reference, it must be
  // our attempt id (what we sent as special_reference) or the order id/number.
  const ref = merchantReference(obj);
  if (ref && ref !== attempt.id && ref !== order.id && ref !== order.order_number) {
    return { ok: false, httpStatus: 400, code: "PAYMOB_REFERENCE_MISMATCH" };
  }

  const providerEventId = `paymob_txn_${String(obj.id)}`;

  // Amount / currency / integration verification BEFORE any order update.
  const amountCents = Number(obj.amount_cents);
  const currency = String(obj.currency ?? "");
  const integrationId = Number(obj.integration_id);
  const integrationOk =
    !params.integrationIds ||
    params.integrationIds.length === 0 ||
    params.integrationIds.includes(integrationId);

  if (
    !Number.isInteger(amountCents) ||
    amountCents !== attempt.amount_minor ||
    amountCents !== order.remaining_due_minor ||
    currency !== "EGP" ||
    currency !== attempt.currency ||
    currency !== order.currency ||
    !integrationOk
  ) {
    const duplicate = recordAuditEvent({
      providerEventId,
      orderId: order.id,
      attemptId: attempt.id,
      eventType: "paymob.amount_mismatch",
      payload: {
        transactionId: String(obj.id),
        amountCents: obj.amount_cents ?? null,
        currency: obj.currency ?? null,
        integrationId: obj.integration_id ?? null,
        expectedAmountMinor: attempt.amount_minor,
        expectedCurrency: attempt.currency,
      },
    });
    return {
      ok: true,
      httpStatus: 200,
      code: "PAYMOB_AMOUNT_MISMATCH_NEEDS_REVIEW",
      duplicate,
      needsReview: true,
      orderStatus: order.status,
      paymentStatus: order.payment_status,
      orderId: order.id,
    };
  }

  // Refunds are out of scope for the Sandbox phase: audit only, no mutation.
  if (obj.is_refunded === true) {
    const duplicate = recordAuditEvent({
      providerEventId,
      orderId: order.id,
      attemptId: attempt.id,
      eventType: "paymob.refunded_ignored_sandbox",
      payload: { transactionId: String(obj.id) },
    });
    return {
      ok: true,
      httpStatus: 200,
      code: "PAYMOB_REFUND_IGNORED_SANDBOX",
      duplicate,
      orderStatus: order.status,
      paymentStatus: order.payment_status,
      orderId: order.id,
    };
  }

  const eventType =
    obj.is_voided === true
      ? "payment.cancelled"
      : obj.pending === true
        ? "payment.pending"
        : obj.success === true
          ? "payment.captured"
          : "payment.failed";

  const result = processPaymentWebhook({
    provider: "paymob",
    providerEventId,
    orderId: order.id,
    attemptId: attempt.id,
    eventType,
    amountMinor: amountCents,
    currency,
    payload: {
      transactionId: String(obj.id),
      paymobOrderId: paymobOrderId(obj),
      integrationId: obj.integration_id ?? null,
      success: obj.success ?? null,
      pending: obj.pending ?? null,
      source: params.source ?? "webhook",
      sandbox: true,
    },
  });

  return {
    ok: true,
    httpStatus: 200,
    code: result.duplicate ? "PAYMOB_DUPLICATE_IGNORED" : "PAYMOB_PROCESSED",
    duplicate: result.duplicate,
    needsReview: "needsReview" in result ? Boolean(result.needsReview) : false,
    orderStatus: result.orderStatus,
    paymentStatus: result.paymentStatus,
    orderId: order.id,
  };
}

/**
 * Rebuild a transaction obj from the signed GET response-callback query
 * parameters Paymob appends to redirection_url. The same 20 HMAC fields are
 * signed, with `id` and `order_id` in the two id slots and flattened
 * `source_data.*` keys. Verification happens in processPaymobWebhook, so an
 * unsigned or tampered return can never capture an order.
 */
export function paymobObjFromResponseParams(
  params: Record<string, string>,
): PaymobTransactionObj {
  const bool = (v: string | undefined) =>
    v === "true" ? true : v === "false" ? false : undefined;
  const pick = (...keys: string[]) => {
    for (const k of keys) if (params[k] !== undefined && params[k] !== "") return params[k];
    return undefined;
  };
  return {
    id: pick("id"),
    amount_cents: pick("amount_cents"),
    created_at: pick("created_at"),
    currency: pick("currency"),
    error_occured: bool(pick("error_occured")),
    has_parent_transaction: bool(pick("has_parent_transaction")),
    integration_id: pick("integration_id"),
    is_3d_secure: bool(pick("is_3d_secure")),
    is_auth: bool(pick("is_auth")),
    is_capture: bool(pick("is_capture")),
    is_refunded: bool(pick("is_refunded")),
    is_standalone_payment: bool(pick("is_standalone_payment")),
    is_voided: bool(pick("is_voided")),
    order: { id: pick("order_id", "order"), merchant_order_id: pick("merchant_order_id") ?? null },
    owner: pick("owner"),
    pending: bool(pick("pending")),
    source_data: {
      pan: pick("source_data.pan", "source_data_pan"),
      sub_type: pick("source_data.sub_type", "source_data_sub_type"),
      type: pick("source_data.type", "source_data_type"),
    },
    success: bool(pick("success")),
    merchant_order_id: pick("merchant_order_id") ?? null,
  };
}
