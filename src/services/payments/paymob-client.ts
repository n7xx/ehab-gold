/**
 * Paymob Intention API client (Sandbox / test mode only).
 *
 * POST {base}/v1/intention/ with header `Authorization: Token <SECRET_KEY>`.
 * Amount is in piasters (cents). The response carries `client_secret`, used
 * once to build the Unified Checkout redirect:
 *   {base}/unifiedcheckout/?publicKey=...&clientSecret=...
 *
 * The redirect back to redirection_url is UX only and is NEVER treated as
 * proof of payment; the HMAC-verified webhook is the source of truth.
 */
import type { PaymobConfig } from "./paymob-config";

export class PaymobApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "PaymobApiError";
    this.status = status;
  }
}

export interface PaymobBillingData {
  first_name: string;
  last_name: string;
  phone_number: string;
  email: string;
  street: string;
  building: string;
  floor: string;
  apartment: string;
  city: string;
  country: string;
  state: string;
}

export interface CreateIntentionParams {
  /** Amount in piasters (EGP minor units), taken from the order server-side. */
  amountCents: number;
  currency: "EGP";
  /** Internal correlation reference; returned in the callback. We use the payment_attempt id. */
  specialReference: string;
  billingData: PaymobBillingData;
  notificationUrl: string;
  redirectionUrl: string;
  itemName?: string;
  extras?: Record<string, string>;
}

export interface PaymobIntention {
  id: string | null;
  intentionOrderId: string | null;
  clientSecret: string;
  checkoutUrl: string;
}

export function buildUnifiedCheckoutUrl(
  baseUrl: string,
  publicKey: string,
  clientSecret: string
): string {
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/unifiedcheckout/`);
  url.searchParams.set("publicKey", publicKey);
  url.searchParams.set("clientSecret", clientSecret);
  return url.toString();
}

type FetchFn = typeof fetch;

export async function createPaymobIntention(
  config: PaymobConfig,
  params: CreateIntentionParams,
  fetchFn: FetchFn = fetch
): Promise<PaymobIntention> {
  if (!Number.isInteger(params.amountCents) || params.amountCents <= 0) {
    throw new PaymobApiError(0, "Amount must be a positive integer number of piasters.");
  }
  if (params.currency !== "EGP") {
    throw new PaymobApiError(0, "Only EGP is supported in this Sandbox phase.");
  }
  if (!params.billingData.phone_number) {
    throw new PaymobApiError(0, "billing_data.phone_number is required by Paymob.");
  }

  const body = {
    amount: params.amountCents,
    currency: params.currency,
    payment_methods: config.integrationIds,
    items: [
      {
        name: params.itemName ?? "Ehab Gold order",
        amount: params.amountCents,
        description: "Ehab Gold Sandbox payment",
        quantity: 1,
      },
    ],
    billing_data: params.billingData,
    extras: params.extras ?? {},
    special_reference: params.specialReference,
    notification_url: params.notificationUrl,
    redirection_url: params.redirectionUrl,
  };

  let res: Response;
  try {
    res = await fetchFn(`${config.baseUrl}/v1/intention/`, {
      method: "POST",
      headers: {
        Authorization: `Token ${config.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new PaymobApiError(0, "Could not reach Paymob. Please try again.");
  }

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data || typeof data.client_secret !== "string" || !data.client_secret) {
    // Do not echo Paymob's raw body to the client; keep status for logs only.
    throw new PaymobApiError(
      res.status,
      `Paymob intention creation failed (HTTP ${res.status}). Check Sandbox keys and integration IDs.`
    );
  }

  const clientSecret = data.client_secret;
  return {
    id: data.id != null ? String(data.id) : null,
    intentionOrderId: data.intention_order_id != null ? String(data.intention_order_id) : null,
    clientSecret,
    checkoutUrl: buildUnifiedCheckoutUrl(config.baseUrl, config.publicKey, clientSecret),
  };
}

/** Split a stored contact name into Paymob's first/last name fields. */
export function splitContactName(fullName: string): { firstName: string; lastName: string } {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Customer", lastName: "Customer" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}
