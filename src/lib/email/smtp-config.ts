/**
 * Generic SMTP configuration from environment variables.
 *
 *   SMTP_HOST        e.g. smtp.example.com            (required)
 *   SMTP_PORT        e.g. 587 (STARTTLS) or 465 (TLS) (default: 465 when
 *                    SMTP_SECURE=true, otherwise 587)
 *   SMTP_SECURE      "true" for implicit TLS (usually port 465);
 *                    "false"/unset for plain + STARTTLS upgrade (usually 587)
 *   SMTP_USER        SMTP username (required together with SMTP_PASS
 *                    for providers that need auth; omit both only for a
 *                    trusted relay that accepts unauthenticated mail)
 *   SMTP_PASS        SMTP password / app password (SMTP_PASSWORD is
 *                    accepted as a legacy alias)
 *   SMTP_FROM        From address (required unless SMTP_USER is an email)
 *   SMTP_FROM_NAME   Optional display name
 *   SMTP_URL         Optional fallback: smtp://user:pass@host:587 or
 *                    smtps://user:pass@host:465 — explicit variables win.
 *
 * Nothing here logs or returns secret values; `missing` names variables
 * only, so callers can report an honest "not configured" state.
 */

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  pass: string | null;
  from: string;
  fromName: string | null;
}

export interface SmtpConfigResult {
  configured: boolean;
  /** Names of missing/invalid variables (never values). */
  missing: string[];
  config: SmtpConfig | null;
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function isEmailAddress(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

function parseBool(value: string | undefined): boolean | null {
  if (value === undefined) return null;
  const v = value.trim().toLowerCase();
  if (["true", "1", "yes"].includes(v)) return true;
  if (["false", "0", "no"].includes(v)) return false;
  return null;
}

interface UrlParts {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
}

function parseSmtpUrl(raw: string | undefined): UrlParts {
  if (!raw?.trim()) return {};
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "smtp:" && url.protocol !== "smtps:") return {};
    const port = url.port ? Number(url.port) : undefined;
    return {
      host: url.hostname || undefined,
      port: port !== undefined && Number.isInteger(port) ? port : undefined,
      secure: url.protocol === "smtps:",
      user: url.username ? decodeURIComponent(url.username) : undefined,
      pass: url.password ? decodeURIComponent(url.password) : undefined,
    };
  } catch {
    return {};
  }
}

export function getSmtpConfig(
  env: Record<string, string | undefined> = process.env,
): SmtpConfigResult {
  const fromUrl = parseSmtpUrl(env.SMTP_URL);
  const host = env.SMTP_HOST?.trim() || fromUrl.host || "";
  const user = env.SMTP_USER?.trim() || fromUrl.user || null;
  const pass = env.SMTP_PASS || env.SMTP_PASSWORD || fromUrl.pass || null;
  const from = env.SMTP_FROM?.trim() || (user && isEmailAddress(user) ? user : "");
  const fromName = env.SMTP_FROM_NAME?.trim() || null;

  const secureFlag = parseBool(env.SMTP_SECURE);
  const rawPort = env.SMTP_PORT?.trim();
  const port = rawPort ? Number(rawPort) : fromUrl.port;
  const secure = secureFlag ?? fromUrl.secure ?? port === 465;
  const resolvedPort = port ?? (secure ? 465 : 587);

  const missing: string[] = [];
  if (!host) missing.push("SMTP_HOST");
  if (!Number.isInteger(resolvedPort) || resolvedPort < 1 || resolvedPort > 65535) {
    missing.push("SMTP_PORT");
  }
  if (secureFlag === null && env.SMTP_SECURE?.trim()) missing.push("SMTP_SECURE");
  // Auth is all-or-nothing: a username without a password (or the reverse)
  // would only fail later at the provider, so report it as unconfigured.
  if (user && !pass) missing.push("SMTP_PASS");
  if (!user && pass) missing.push("SMTP_USER");
  if (!from || !isEmailAddress(from)) missing.push("SMTP_FROM");

  if (missing.length > 0) return { configured: false, missing, config: null };
  return {
    configured: true,
    missing: [],
    config: { host, port: resolvedPort, secure, user, pass, from, fromName },
  };
}

/** Public base URL for links inside emails (no trailing slash). */
export function appBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.APP_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
