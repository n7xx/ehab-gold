/**
 * Paymob Sandbox (test mode) configuration.
 *
 * Safety contract for this integration phase:
 * - PAYMOB_MODE must be exactly "test". Any other value (including "live")
 *   is refused, so a stray env change can never silently enable real money.
 * - PAYMENTS_LIVE_ENABLED must not be "true".
 * - Keys that look like live keys (containing "_live_") are refused.
 * - Egypt base URL only: https://accept.paymob.com
 *   (test and live share the base URL; the keys decide the mode).
 *
 * Secrets are read server-side only and are never returned to the client.
 */

export const PAYMOB_EGYPT_BASE_URL = "https://accept.paymob.com";

export class PaymobConfigError extends Error {
  readonly code: string;
  readonly missing: string[];
  constructor(code: string, message: string, missing: string[] = []) {
    super(message);
    this.name = "PaymobConfigError";
    this.code = code;
    this.missing = missing;
  }
}

export interface PaymobConfig {
  mode: "test";
  baseUrl: string;
  secretKey: string;
  publicKey: string;
  hmacSecret: string;
  integrationIds: number[];
  appUrl: string;
  /** Public HTTPS webhook URL Paymob POSTs to (never a protected preview). */
  notificationUrl: string;
  /** True when the webhook URL is localhost: Paymob cannot reach it. */
  webhookUnreachable: boolean;
}

type Env = Record<string, string | undefined>;

function parseIntegrationIds(env: Env): number[] {
  const raw: string[] = [];
  if (env.PAYMOB_INTEGRATION_IDS) raw.push(...env.PAYMOB_INTEGRATION_IDS.split(","));
  for (const name of [
    "PAYMOB_INTEGRATION_ID_CARD",
    "PAYMOB_INTEGRATION_ID_WALLET",
    "PAYMOB_INTEGRATION_ID_KIOSK",
    "PAYMOB_CARD_INTEGRATION_ID",
    "PAYMOB_WALLET_INTEGRATION_ID",
  ]) {
    if (env[name]) raw.push(env[name] as string);
  }
  const ids = raw
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)];
}

function assertSandboxOnly(env: Env): void {
  const mode = (env.PAYMOB_MODE ?? "test").trim().toLowerCase();
  if (mode !== "test") {
    throw new PaymobConfigError(
      "PAYMOB_LIVE_REFUSED",
      `PAYMOB_MODE="${mode}" is refused in this phase. Only PAYMOB_MODE=test (Sandbox) is allowed.`
    );
  }
  if ((env.PAYMENTS_LIVE_ENABLED ?? "false").trim().toLowerCase() === "true") {
    throw new PaymobConfigError(
      "PAYMENTS_LIVE_REFUSED",
      "PAYMENTS_LIVE_ENABLED=true is refused in this phase. Keep it false until the go-live checklist is approved by the owner."
    );
  }
  for (const name of ["PAYMOB_SECRET_KEY", "PAYMOB_PUBLIC_KEY"]) {
    const value = env[name] ?? "";
    if (/_live_/i.test(value)) {
      throw new PaymobConfigError(
        "PAYMOB_LIVE_KEY_REFUSED",
        `${name} looks like a live key. Only test keys are allowed in Sandbox phase.`
      );
    }
  }
}

function resolveBaseUrl(env: Env): string {
  const raw = (env.PAYMOB_BASE_URL ?? PAYMOB_EGYPT_BASE_URL).trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PaymobConfigError("PAYMOB_BAD_BASE_URL", "PAYMOB_BASE_URL is not a valid URL.");
  }
  if (url.protocol !== "https:" || url.host !== "accept.paymob.com") {
    throw new PaymobConfigError(
      "PAYMOB_BAD_BASE_URL",
      "PAYMOB_BASE_URL must be https://accept.paymob.com (Egypt) in this phase."
    );
  }
  return PAYMOB_EGYPT_BASE_URL;
}

function resolveAppUrl(
  env: Env,
  requestOrigin?: string
): { appUrl: string; notificationUrl: string; webhookUnreachable: boolean } {
  // Redirect base: the origin the checkout started from, so the owner
  // cookie matches (Preview has no APP_URL; localhost broke both the
  // browser return and the webhook on 2026-12-30).
  const raw = (requestOrigin ?? env.APP_URL ?? "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PaymobConfigError("PAYMOB_BAD_APP_URL", "APP_URL is not a valid URL.");
  }
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (!isLocal && url.protocol !== "https:") {
    throw new PaymobConfigError(
      "PAYMOB_BAD_APP_URL",
      "APP_URL must be a public HTTPS origin so Paymob can reach the webhook."
    );
  }
  // Webhook target: explicit PAYMOB_NOTIFICATION_URL wins so callbacks land
  // on the public domain (shared Neon) even when checkout runs on a
  // Vercel-auth-protected Preview that Paymob cannot POST to.
  const notifyRaw = (env.PAYMOB_NOTIFICATION_URL ?? `${raw}/api/payments/paymob/webhook`)
    .trim()
    .replace(/\/+$/, "");
  let notifyUrl: URL;
  try {
    notifyUrl = new URL(notifyRaw);
  } catch {
    throw new PaymobConfigError(
      "PAYMOB_BAD_NOTIFICATION_URL",
      "PAYMOB_NOTIFICATION_URL is not a valid URL."
    );
  }
  const notifyLocal = ["localhost", "127.0.0.1", "::1"].includes(notifyUrl.hostname);
  if (!notifyLocal && notifyUrl.protocol !== "https:") {
    throw new PaymobConfigError(
      "PAYMOB_BAD_NOTIFICATION_URL",
      "PAYMOB_NOTIFICATION_URL must be a public HTTPS URL."
    );
  }
  return { appUrl: raw, notificationUrl: notifyRaw, webhookUnreachable: notifyLocal };
}

/**
 * Full config for creating an intention. Throws PaymobConfigError with the
 * exact missing env names (never values) when the owner has not supplied
 * Sandbox credentials yet.
 */
export function getPaymobConfig(env: Env = process.env, requestOrigin?: string): PaymobConfig {
  assertSandboxOnly(env);
  const integrationIds = parseIntegrationIds(env);
  const missing: string[] = [];
  if (!env.PAYMOB_SECRET_KEY) missing.push("PAYMOB_SECRET_KEY");
  if (!env.PAYMOB_PUBLIC_KEY) missing.push("PAYMOB_PUBLIC_KEY");
  if (!env.PAYMOB_HMAC_SECRET) missing.push("PAYMOB_HMAC_SECRET");
  if (integrationIds.length === 0) {
    missing.push("PAYMOB_INTEGRATION_IDS (or PAYMOB_INTEGRATION_ID_CARD)");
  }
  if (missing.length > 0) {
    throw new PaymobConfigError(
      "PAYMOB_NOT_CONFIGURED",
      `Paymob Sandbox is not configured. Missing: ${missing.join(", ")}`,
      missing
    );
  }
  const { appUrl, notificationUrl, webhookUnreachable } = resolveAppUrl(env, requestOrigin);
  return {
    mode: "test",
    baseUrl: resolveBaseUrl(env),
    secretKey: env.PAYMOB_SECRET_KEY as string,
    publicKey: env.PAYMOB_PUBLIC_KEY as string,
    hmacSecret: env.PAYMOB_HMAC_SECRET as string,
    integrationIds,
    appUrl,
    notificationUrl,
    webhookUnreachable,
  };
}

/** Config needed only to verify/process a webhook (no public key needed). */
export function getPaymobWebhookConfig(env: Env = process.env): {
  hmacSecret: string;
  integrationIds: number[];
} {
  assertSandboxOnly(env);
  if (!env.PAYMOB_HMAC_SECRET) {
    throw new PaymobConfigError(
      "PAYMOB_NOT_CONFIGURED",
      "Paymob Sandbox webhook is not configured. Missing: PAYMOB_HMAC_SECRET",
      ["PAYMOB_HMAC_SECRET"]
    );
  }
  return {
    hmacSecret: env.PAYMOB_HMAC_SECRET,
    integrationIds: parseIntegrationIds(env),
  };
}

/** Non-secret status for diagnostics/pages. Never includes key values. */
export function paymobSandboxStatus(env: Env = process.env): {
  mode: string;
  liveEnabled: boolean;
  configured: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  if (!env.PAYMOB_SECRET_KEY) missing.push("PAYMOB_SECRET_KEY");
  if (!env.PAYMOB_PUBLIC_KEY) missing.push("PAYMOB_PUBLIC_KEY");
  if (!env.PAYMOB_HMAC_SECRET) missing.push("PAYMOB_HMAC_SECRET");
  if (parseIntegrationIds(env).length === 0) missing.push("PAYMOB_INTEGRATION_IDS");
  return {
    mode: (env.PAYMOB_MODE ?? "test").trim().toLowerCase(),
    liveEnabled: (env.PAYMENTS_LIVE_ENABLED ?? "false").trim().toLowerCase() === "true",
    configured: missing.length === 0,
    missing,
  };
}
