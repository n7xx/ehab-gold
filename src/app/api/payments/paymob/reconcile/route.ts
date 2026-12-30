import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, clientIp, rateLimit } from "@/lib/security";
import { durableMutation, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";
import {
  PaymobConfigError,
  getPaymobWebhookConfig,
  paymobObjFromResponseParams,
  processPaymobWebhook,
} from "@/services/payments";

/**
 * POST /api/payments/paymob/reconcile
 * Reconciliation fallback for a missed webhook: the browser forwards the
 * signed GET response-callback parameters Paymob appended to the return
 * URL. Nothing is trusted until the HMAC-SHA512 over the same 20 fields
 * verifies server-side and amount/currency/reference/integration match the
 * stored attempt and order. Processing is idempotent on the transaction
 * id, exactly like the webhook, so a late webhook retry is a duplicate.
 */
const BodySchema = z.object({
  orderId: z.string().min(3).max(120),
  params: z.record(z.string(), z.string()).refine((p) => Object.keys(p).length <= 40),
});

async function POST_handler(req: NextRequest) {
  if (!assertSameOrigin(req)) {
    return NextResponse.json({ code: "FORBIDDEN_ORIGIN" }, { status: 403 });
  }
  const limit = rateLimit(`paymob-reconcile:${clientIp(req)}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ code: "RATE_LIMITED" }, { status: 429 });
  }
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  }
  let config;
  try {
    config = getPaymobWebhookConfig();
  } catch (err) {
    if (err instanceof PaymobConfigError) {
      return NextResponse.json({ code: err.code, missing: err.missing }, { status: 503 });
    }
    throw err;
  }
  const { orderId, params } = parsed.data;
  const obj = paymobObjFromResponseParams(params);
  const result = processPaymobWebhook({
    type: "TRANSACTION",
    obj,
    receivedHmac: params.hmac ?? null,
    hmacSecret: config.hmacSecret,
    integrationIds: config.integrationIds,
    source: "response_callback",
  });
  console.info(
    `paymob reconcile order=${orderId} txn=${String(obj.id ?? "?")} code=${result.code} paymentStatus=${result.paymentStatus ?? "?"}`,
  );
  return NextResponse.json(
    {
      ok: result.ok,
      code: result.code,
      duplicate: result.duplicate ?? false,
      paymentStatus: result.paymentStatus ?? null,
      orderStatus: result.orderStatus ?? null,
    },
    { status: result.httpStatus },
  );
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), { refreshTables: PAYMENT_REFRESH_TABLES });
}
