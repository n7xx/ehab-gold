/**
 * Password recovery tokens.
 * - 32 random bytes, base64url, sent only inside the email link.
 * - Only the SHA-256 hash is stored; a database leak cannot reset anyone.
 * - 60 minute expiry, single use, issuing a new token invalidates older
 *   unused ones, and a successful reset revokes every session.
 */
import crypto from "node:crypto";
import { getDb, newId, nowIso, toPlain, withTx, writeAudit } from "./db";
import { hashPassword } from "./auth";

export const PASSWORD_RESET_TTL_MINUTES = 60;

export function hashResetToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function issuePasswordResetToken(userId: string): {
  token: string;
  expiresAt: string;
} {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + PASSWORD_RESET_TTL_MINUTES * 60_000,
  ).toISOString();
  withTx((db) => {
    // Only the newest link works.
    db.prepare(
      "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
    ).run(nowIso(), userId);
    db.prepare(
      `INSERT INTO password_reset_tokens
         (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    ).run(newId("prt"), userId, hashResetToken(token), expiresAt, nowIso());
  });
  return { token, expiresAt };
}

export type ResetPasswordResult =
  | { ok: true; userId: string }
  | { ok: false; code: "INVALID_OR_EXPIRED_TOKEN" };

/**
 * Consume a token and set the new password atomically.
 * Unknown, expired and already-used tokens all return the same code so
 * the endpoint cannot be used to probe token state.
 */
export function resetPasswordWithToken(
  token: string,
  newPassword: string,
): ResetPasswordResult {
  if (!token || token.length < 20 || token.length > 200) {
    return { ok: false, code: "INVALID_OR_EXPIRED_TOKEN" };
  }
  const db = getDb();
  const row = toPlain<{
    id: string;
    user_id: string;
    expires_at: string;
    used_at: string | null;
  }>(
    db
      .prepare(
        "SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?",
      )
      .get(hashResetToken(token)),
  );
  if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, code: "INVALID_OR_EXPIRED_TOKEN" };
  }
  const passwordHash = hashPassword(newPassword);
  const consumed = withTx((tx) => {
    // Claim the token first; a concurrent replay loses here.
    const claim = tx
      .prepare(
        "UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL",
      )
      .run(nowIso(), row.id);
    if (Number(claim.changes) !== 1) return false;
    tx.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      passwordHash,
      row.user_id,
    );
    tx.prepare(
      "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
    ).run(nowIso(), row.user_id);
    // Shared-device safety: every existing session is revoked.
    tx.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.user_id);
    return true;
  });
  if (!consumed) return { ok: false, code: "INVALID_OR_EXPIRED_TOKEN" };
  writeAudit({
    actorId: row.user_id,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "user",
    entityId: row.user_id,
    reason: "Password reset via emailed one-time link; sessions revoked",
  });
  return { ok: true, userId: row.user_id };
}
