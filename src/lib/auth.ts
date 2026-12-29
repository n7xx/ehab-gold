/**
 * Authentication, Session Cookies, Guest Ownership Tokens, and RBAC.
 * - Passwords hashed with Node crypto.scryptSync + random salt.
 * - Session IDs stored in DB with httpOnly, sameSite=lax cookies.
 * - Role separation enforced strictly on server (Section 17).
 */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb, newId, nowIso, toPlain, toPlainList, writeAudit } from "./db";

export type UserRole =
  | "customer"
  | "sales"
  | "inventory"
  | "pricing"
  | "finance"
  | "content"
  | "support"
  | "admin";

export interface SessionUser {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  role: UserRole;
  locale: string;
  branchIds: string[];
}

export const SESSION_COOKIE = "eg_session";
export const OWNER_COOKIE = "eg_owner";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function createSession(userId: string, userAgent?: string): { id: string; expiresAt: string } {
  const db = getDb();
  const id = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    "INSERT INTO sessions (id, user_id, expires_at, user_agent, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, userId, expiresAt, userAgent ?? null, nowIso());
  return { id, expiresAt };
}

export function getUserBySessionId(sessionId?: string | null): SessionUser | null {
  if (!sessionId) return null;
  const db = getDb();
  const row = toPlain<{
    id: string;
    email: string | null;
    phone: string | null;
    full_name: string;
    role: UserRole;
    locale: string;
    expires_at: string;
  }>(
    db
      .prepare(
        `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.locale, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ?`
      )
      .get(sessionId)
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return null;
  }
  const branches = toPlainList<{ branch_id: string }>(
    db.prepare("SELECT branch_id FROM branch_memberships WHERE user_id = ?").all(row.id)
  ).map((b) => b.branch_id);
  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    full_name: row.full_name,
    role: row.role,
    locale: row.locale,
    branchIds: branches,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  return getUserBySessionId(store.get(SESSION_COOKIE)?.value);
}

/** Stable guest ownership token for anonymous cart/wishlist/orders/bookings */
export async function getOwnerToken(): Promise<string> {
  const store = await cookies();
  const existing = store.get(OWNER_COOKIE)?.value;
  if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
  const user = await getSessionUser();
  if (user) return `usr_${user.id}`;
  return "";
}

export function generateOwnerToken(): string {
  return `gst_${crypto.randomBytes(12).toString("hex")}`;
}

export function canPerformRole(user: SessionUser | null, allowedRoles: UserRole[]): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return allowedRoles.includes(user.role);
}

/** Server-side branch access guard — rejects cross-branch unauthorized reads/writes */
export function assertBranchAccess(user: SessionUser, branchId: string): boolean {
  if (user.role === "admin" || user.role === "finance" || user.role === "pricing") return true;
  if (user.branchIds.includes(branchId)) return true;
  writeAudit({
    actorId: user.id,
    actorRole: user.role,
    branchId,
    action: "UNAUTHORIZED_BRANCH_ACCESS",
    entityType: "branch",
    entityId: branchId,
    reason: "User attempted to access branch outside assigned memberships",
  });
  return false;
}

export function createDemoUserIfMissing(params: {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  password: string;
  branchIds?: string[];
}) {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(params.email);
  if (existing) return;
  db.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'ar', 0, ?)`
  ).run(
    params.id,
    params.email,
    params.phone,
    params.fullName,
    hashPassword(params.password),
    params.role,
    nowIso()
  );
  for (const bid of params.branchIds ?? []) {
    db.prepare(
      "INSERT OR IGNORE INTO branch_memberships (user_id, branch_id) VALUES (?, ?)"
    ).run(params.id, bid);
  }
}

export function requireAuthError(code: "UNAUTHORIZED" | "FORBIDDEN" = "UNAUTHORIZED") {
  return {
    code,
    messageAr:
      code === "UNAUTHORIZED"
        ? "يجب تسجيل الدخول للوصول إلى هذه الصفحة."
        : "ليس لديك صلاحية تنفيذ هذا الإجراء.",
    messageEn:
      code === "UNAUTHORIZED"
        ? "Authentication required to perform this action."
        : "You do not have permission to perform this action.",
  };
}
