import crypto from "node:crypto";

/** Demo-only features (simulator, demo accounts, reset) require explicit demo mode. */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Payment simulator must never confirm a real order in production. */
export function paymentSimulatorAllowed(): boolean {
  return isDemoMode() && process.env.PAYMENT_MODE !== "hosted_gateway";
}

export function secureCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction(),
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (isProduction() && !isDemoMode()) {
    throw new Error("AUTH_SECRET (32+ chars) is required in production");
  }
  return "ehab-gold-local-demo-secret-do-not-use-in-production";
}

function sign(value: string): string {
  return crypto.createHmac("sha256", authSecret()).update(value).digest("base64url");
}

/** Guest owner tokens are HMAC-signed so they cannot be forged from a user id. */
export function issueOwnerToken(): string {
  const id = `gst_${crypto.randomBytes(18).toString("base64url")}`;
  return `${id}.${sign(id)}`;
}

export function verifyOwnerToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra) return null;
  if (!/^gst_[A-Za-z0-9_-]{16,64}$/.test(id)) return null;
  let expected: Buffer;
  try {
    expected = Buffer.from(sign(id));
  } catch {
    return null;
  }
  const given = Buffer.from(signature);
  if (expected.length !== given.length) return null;
  return crypto.timingSafeEqual(expected, given) ? token : null;
}

export function hashSessionId(sessionId: string): string {
  return crypto.createHash("sha256").update(sessionId).digest("hex");
}

/**
 * Small in-process rate limiter for auth endpoints.
 * Production multi-instance deployments should back this with Redis;
 * the interface stays the same.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

/** Reject cross-origin state-changing requests (CSRF defence in depth). */
export function assertSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function stripSecrets<T extends Record<string, unknown>>(row: T): Omit<T, "owner_token" | "access_token" | "password_hash"> {
  const copy = { ...row } as Record<string, unknown>;
  delete copy.owner_token;
  delete copy.access_token;
  delete copy.password_hash;
  return copy as Omit<T, "owner_token" | "access_token" | "password_hash">;
}
