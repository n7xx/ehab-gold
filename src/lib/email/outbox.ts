/**
 * Transactional email outbox.
 *
 * Every email is recorded first (email_outbox), then delivery is attempted
 * over SMTP. Statuses are honest:
 *   pending         queued, not delivered yet (retryable)
 *   sent            SMTP server accepted it (provider_message_id recorded)
 *   failed          last attempt failed (last_error recorded, retryable
 *                   until MAX_ATTEMPTS via processEmailOutbox)
 *   not_configured  SMTP env is incomplete; nothing was sent and nothing
 *                   pretends otherwise. When the owner configures SMTP,
 *                   the user simply re-requests (reset) or the next
 *                   order/booking/welcome sends normally.
 *
 * Password-reset payloads contain the one-time link, so they are scrubbed
 * from the row as soon as the email is sent or parked as not_configured.
 */
import { getDb, newId, nowIso, toPlain, toPlainList } from "../db";
import { getSmtpConfig, isEmailAddress, type SmtpConfig } from "./smtp-config";
import { sendSmtpEmail } from "./smtp-client";
import {
  normalizeEmailLocale,
  renderEmailTemplate,
  type EmailLocale,
  type EmailTemplateData,
  type EmailTemplateName,
} from "./templates";

export type EmailStatus = "pending" | "sent" | "failed" | "not_configured";
export const EMAIL_MAX_ATTEMPTS = 5;

export interface EnqueueEmailParams {
  to: string;
  template: EmailTemplateName;
  locale?: EmailLocale | string | null;
  data: EmailTemplateData;
  userId?: string | null;
  /** Unique key (e.g. `order:<id>`) so replays never double-send. */
  dedupeKey?: string;
}

export interface EmailOutboxRow {
  id: string;
  dedupe_key: string | null;
  user_id: string | null;
  recipient: string;
  template: EmailTemplateName;
  locale: string;
  payload_json: string;
  status: EmailStatus;
  attempts: number;
  last_error: string | null;
  provider_message_id: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

function scrubbedPayload(template: EmailTemplateName, data: EmailTemplateData): string {
  if (template === "password_reset") return JSON.stringify({ scrubbed: true });
  return JSON.stringify(data);
}

export function enqueueEmail(params: EnqueueEmailParams): EmailOutboxRow | null {
  const to = params.to.trim().toLowerCase();
  if (!isEmailAddress(to)) return null;
  const db = getDb();
  if (params.dedupeKey) {
    const existing = toPlain<EmailOutboxRow>(
      db.prepare("SELECT * FROM email_outbox WHERE dedupe_key = ?").get(params.dedupeKey),
    );
    if (existing) return existing;
  }
  const { configured } = getSmtpConfig();
  const id = newId("eml");
  const now = nowIso();
  const status: EmailStatus = configured ? "pending" : "not_configured";
  // A reset link is only stored while delivery is actually possible.
  const payload =
    status === "not_configured"
      ? scrubbedPayload(params.template, params.data)
      : JSON.stringify(params.data);
  db.prepare(
    `INSERT INTO email_outbox
       (id, dedupe_key, user_id, recipient, template, locale, payload_json,
        status, attempts, last_error, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
  ).run(
    id,
    params.dedupeKey ?? null,
    params.userId ?? null,
    to,
    params.template,
    normalizeEmailLocale(params.locale),
    payload,
    status,
    configured ? null : "SMTP not configured",
    now,
    now,
  );
  return toPlain<EmailOutboxRow>(
    db.prepare("SELECT * FROM email_outbox WHERE id = ?").get(id),
  );
}

function sanitizeError(err: unknown, config: SmtpConfig | null): string {
  let message = err instanceof Error ? err.message : String(err);
  if (config?.pass) message = message.split(config.pass).join("[redacted]");
  if (config?.user) message = message.split(config.user).join("[redacted]");
  return message.slice(0, 300);
}

/** Attempt delivery of one outbox row. Never throws. */
export async function deliverEmail(
  id: string,
  opts: { config?: SmtpConfig } = {},
): Promise<EmailStatus> {
  const db = getDb();
  const row = toPlain<EmailOutboxRow>(
    db.prepare("SELECT * FROM email_outbox WHERE id = ?").get(id),
  );
  if (!row) return "failed";
  if (row.status === "sent") return "sent";

  const resolved = opts.config
    ? { configured: true, config: opts.config }
    : getSmtpConfig();
  if (!resolved.configured || !resolved.config) {
    db.prepare(
      `UPDATE email_outbox
       SET status = 'not_configured', last_error = 'SMTP not configured',
           payload_json = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      row.template === "password_reset"
        ? JSON.stringify({ scrubbed: true })
        : row.payload_json,
      nowIso(),
      id,
    );
    return "not_configured";
  }

  let data: EmailTemplateData = {};
  try {
    data = JSON.parse(row.payload_json) as EmailTemplateData;
  } catch {
    data = {};
  }
  const rendered = renderEmailTemplate(
    row.template,
    normalizeEmailLocale(row.locale),
    data,
  );
  try {
    const result = await sendSmtpEmail(resolved.config, {
      to: row.recipient,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
    db.prepare(
      `UPDATE email_outbox
       SET status = 'sent', attempts = attempts + 1, last_error = NULL,
           provider_message_id = ?, sent_at = ?, payload_json = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      result.messageId,
      nowIso(),
      scrubbedPayload(row.template, data),
      nowIso(),
      id,
    );
    return "sent";
  } catch (err) {
    db.prepare(
      `UPDATE email_outbox
       SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ?
       WHERE id = ?`,
    ).run(sanitizeError(err, resolved.config), nowIso(), id);
    return "failed";
  }
}

/**
 * Enqueue and immediately attempt delivery. Email problems never fail the
 * caller's main operation (registration/order/booking); the honest status
 * is recorded in the outbox instead.
 */
export async function enqueueAndDeliverEmail(
  params: EnqueueEmailParams,
): Promise<{ id: string | null; status: EmailStatus | "skipped" }> {
  try {
    const row = enqueueEmail(params);
    if (!row) return { id: null, status: "skipped" };
    if (row.status === "sent" || row.status === "not_configured") {
      return { id: row.id, status: row.status };
    }
    const status = await deliverEmail(row.id);
    return { id: row.id, status };
  } catch (err) {
    console.error("email enqueue/deliver failed", sanitizeError(err, null));
    return { id: null, status: "failed" };
  }
}

/** Retry pending/failed rows (for a cron or admin action). */
export async function processEmailOutbox(limit = 20): Promise<{
  attempted: number;
  sent: number;
  failed: number;
  notConfigured: number;
}> {
  const rows = toPlainList<{ id: string }>(
    getDb()
      .prepare(
        `SELECT id FROM email_outbox
         WHERE status IN ('pending', 'failed') AND attempts < ?
         ORDER BY created_at ASC LIMIT ?`,
      )
      .all(EMAIL_MAX_ATTEMPTS, limit),
  );
  let sent = 0;
  let failed = 0;
  let notConfigured = 0;
  for (const row of rows) {
    const status = await deliverEmail(row.id);
    if (status === "sent") sent++;
    else if (status === "not_configured") notConfigured++;
    else failed++;
  }
  return { attempted: rows.length, sent, failed, notConfigured };
}
