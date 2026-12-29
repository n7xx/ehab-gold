/**
 * Environment validation. Never prints secret values; only names.
 * Production (DEMO_MODE=false) requires the full set; demo stays permissive.
 */
const REQUIRED_PRODUCTION = [
  "APP_URL",
  "AUTH_SECRET",
  "CRON_SECRET",
  "DATABASE_URL",
] as const;

export function validateEnv(env: NodeJS.ProcessEnv = process.env): {
  ok: boolean;
  missing: string[];
  demoMode: boolean;
  paymentsLive: boolean;
} {
  const demoMode = env.DEMO_MODE === "true";
  const paymentsLive = env.PAYMENTS_LIVE_ENABLED === "true";
  const missing: string[] = [];
  if (!demoMode) {
    for (const name of REQUIRED_PRODUCTION) {
      if (!env[name]?.trim()) missing.push(name);
    }
  }
  if (paymentsLive && env.PAYMOB_MODE !== "live") {
    missing.push("PAYMOB_MODE=live (required before PAYMENTS_LIVE_ENABLED=true)");
  }
  return { ok: missing.length === 0, missing, demoMode, paymentsLive };
}
