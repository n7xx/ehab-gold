/**
 * Paymob transaction callback (webhook) HMAC verification.
 *
 * Paymob POSTs { type, obj } to notification_url with the signature in the
 * `hmac` query parameter. The signature is HMAC-SHA512 (hex) keyed with the
 * merchant HMAC secret over the concatenation, with no separators, of these
 * obj values in this exact order:
 *
 *   amount_cents, created_at, currency, error_occured,
 *   has_parent_transaction, id, integration_id, is_3d_secure, is_auth,
 *   is_capture, is_refunded, is_standalone_payment, is_voided, order.id,
 *   owner, pending, source_data.pan, source_data.sub_type, source_data.type,
 *   success
 *
 * Booleans are rendered as the literal strings "true" / "false".
 * Missing/null values render as empty strings.
 */
import crypto from "node:crypto";

export type PaymobTransactionObj = Record<string, unknown> & {
  id?: number | string;
  amount_cents?: number | string;
  currency?: string;
  success?: boolean;
  pending?: boolean;
  is_voided?: boolean;
  is_refunded?: boolean;
  integration_id?: number | string;
  merchant_order_id?: string | number | null;
  order?: { id?: number | string; merchant_order_id?: string | number | null } | number | string | null;
  source_data?: { pan?: string; sub_type?: string; type?: string } | null;
};

function render(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

function orderIdOf(obj: PaymobTransactionObj): unknown {
  if (obj.order && typeof obj.order === "object") return obj.order.id;
  return obj.order;
}

/** The exact concatenated string Paymob signs. Exported for tests/audits. */
export function buildPaymobHmacPayload(obj: PaymobTransactionObj): string {
  const source = (obj.source_data ?? {}) as Record<string, unknown>;
  const values: unknown[] = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    orderIdOf(obj),
    obj.owner,
    obj.pending,
    source.pan,
    source.sub_type,
    source.type,
    obj.success,
  ];
  return values.map(render).join("");
}

export function computePaymobHmac(obj: PaymobTransactionObj, hmacSecret: string): string {
  return crypto
    .createHmac("sha512", hmacSecret)
    .update(buildPaymobHmacPayload(obj), "utf8")
    .digest("hex");
}

/** Constant-time comparison; never throws on malformed input. */
export function verifyPaymobHmac(
  obj: PaymobTransactionObj,
  receivedHmac: string | null | undefined,
  hmacSecret: string
): boolean {
  if (!receivedHmac || !hmacSecret || !obj || typeof obj !== "object") return false;
  const expected = Buffer.from(computePaymobHmac(obj, hmacSecret), "utf8");
  const received = Buffer.from(receivedHmac.trim().toLowerCase(), "utf8");
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}
