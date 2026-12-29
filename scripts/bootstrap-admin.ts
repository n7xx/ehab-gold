/**
 * One-time owner bootstrap. Usage:
 *   ADMIN_EMAIL=owner@example.com ADMIN_BOOTSTRAP_PASSWORD='strong-password' npm run bootstrap-admin
 * The password comes from the environment only and is never printed or committed.
 */
import { getDb, newId, nowIso } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || "";
const username = process.env.ADMIN_USERNAME || "ehabgold_admin";

if (!email.includes("@")) throw new Error("Set ADMIN_EMAIL to the owner email");
if (password.length < 14) throw new Error("ADMIN_BOOTSTRAP_PASSWORD must be at least 14 characters");

const db = getDb();
const existing = db.prepare("SELECT id FROM users WHERE LOWER(email) = ?").get(email) as { id: string } | undefined;
if (existing) {
  db.prepare("UPDATE users SET password_hash = ?, role = 'admin' WHERE id = ?").run(hashPassword(password), existing.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(existing.id);
  console.log(`Admin ${username} (${email}) password reset and sessions revoked.`);
} else {
  const id = newId("usr");
  db.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
     VALUES (?, ?, NULL, ?, ?, 'admin', 'ar', 0, ?)`
  ).run(id, email, username, hashPassword(password), nowIso());
  console.log(`Admin ${username} (${email}) created. Sign in at /admin and rotate the password.`);
}
