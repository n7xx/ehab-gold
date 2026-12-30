import { NextRequest, NextResponse } from "next/server";
import { PaymobConfigError, getPaymobWebhookConfig, processPaymobWebhook } from "@/services/payments";
import { durableMutation, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

/**
 * POST /api/payments/paymob/webhook?hmac=<signature>
 * Paymob transaction processed callback. This HMAC-verified server-to-server
 * callback is the only source of truth for payment state; the browser
 * redirect is never trusted.
 */
async function POST_handler(req: NextRequest) {
  let config;
  try {
    config = getPaymobWebhookConfig();
  } catch (err) {
    if (err instanceof PaymobConfigError) {
      return NextResponse.json({ code: err.code, missing: err.missing }, { status: 503 });
    }
    throw err;
  }

  const body = (await req.json().catch(() => null)) as
    | { type?: unknown; obj?: Record<string, unknown> }
    | null;
  // Card-token callbacks share this URL. We never save cards in the Sandbox
  // phase, so acknowledge without any mutation instead of failing HMAC.
  if (body && body.type === "TOKEN") {
    console.info("paymob webhook token callback ignored");
    return NextResponse.json({ ok: true, code: "PAYMOB_TOKEN_IGNORED" }, { status: 200 });
  }
  if (!body || typeof body !== "object" || !body.obj || typeof body.obj !== "object") {
    return NextResponse.json({ code: "PAYMOB_BAD_PAYLOAD" }, { status: 400 });
  }

  const result = processPaymobWebhook({
    type: body.type,
    obj: body.obj,
    receivedHmac: req.nextUrl.searchParams.get("hmac"),
    hmacSecret: config.hmacSecret,
    integrationIds: config.integrationIds,
  });

  // Outcome log only: never the HMAC, secret or card data.
  console.info(
    `paymob webhook txn=${String(body.obj.id ?? "?")} code=${result.code} paymentStatus=${result.paymentStatus ?? "?"} duplicate=${result.duplicate ?? false}`,
  );
  return NextResponse.json(
    {
      ok: result.ok,
      code: result.code,
      duplicate: result.duplicate ?? false,
      needsReview: result.needsReview ?? false,
    },
    { status: result.httpStatus }
  );
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  // Refresh payment tables from Neon first: the order/attempt may have been
  // created by another instance (e.g. Preview) after this one warmed up.
  return durableMutation(() => POST_handler(...args), { refreshTables: PAYMENT_REFRESH_TABLES });
}
