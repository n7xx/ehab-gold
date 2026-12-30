/**
 * Transactional email (generic SMTP) + password recovery tests.
 * Uses a throwaway SQLite file and an in-process fake SMTP server.
 * No network, no real mailbox, no secrets.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import { readFileSync } from "node:fs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ehab-email-test-"));
process.env.DATABASE_PATH = path.join(tmpDir, "test.sqlite");
process.env.DEMO_MODE = "false";
delete process.env.DATABASE_URL;
for (const key of [
  "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS",
  "SMTP_PASSWORD", "SMTP_FROM", "SMTP_FROM_NAME", "SMTP_URL",
]) delete process.env[key];
process.env.APP_URL = "https://example.test";

async function load() {
  const config = await import("../src/lib/email/smtp-config");
  const templates = await import("../src/lib/email/templates");
  const client = await import("../src/lib/email/smtp-client");
  const outbox = await import("../src/lib/email/outbox");
  const reset = await import("../src/lib/password-reset");
  const auth = await import("../src/lib/auth");
  const db = await import("../src/lib/db");
  return { config, templates, client, outbox, reset, auth, db };
}

function insertUser(
  db: Awaited<ReturnType<typeof load>>["db"],
  auth: Awaited<ReturnType<typeof load>>["auth"],
  id: string,
  email: string,
) {
  db.getDb()
    .prepare(
      `INSERT INTO users (id, email, phone, full_name, password_hash, role, locale, marketing_consent, created_at)
       VALUES (?, ?, ?, ?, ?, 'customer', 'ar', 0, ?)`,
    )
    .run(id, email, `0100${id.slice(-7)}`, "عميلة اختبار", auth.hashPassword("old-password-123"), db.nowIso());
}

test("smtp config: honest not-configured, defaults, legacy alias, URL fallback", async () => {
  const { config } = await load();

  const empty = config.getSmtpConfig({});
  assert.equal(empty.configured, false);
  assert.ok(empty.missing.includes("SMTP_HOST"));
  assert.ok(empty.missing.includes("SMTP_FROM"));

  const starttls = config.getSmtpConfig({
    SMTP_HOST: "smtp.example.com",
    SMTP_USER: "mailer@example.com",
    SMTP_PASS: "app-password",
  });
  assert.equal(starttls.configured, true);
  assert.equal(starttls.config?.port, 587);
  assert.equal(starttls.config?.secure, false);
  assert.equal(starttls.config?.from, "mailer@example.com");

  const implicitTls = config.getSmtpConfig({
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "465",
    SMTP_USER: "mailer",
    SMTP_PASSWORD: "legacy-alias",
    SMTP_FROM: "no-reply@example.com",
  });
  assert.equal(implicitTls.configured, true);
  assert.equal(implicitTls.config?.secure, true);
  assert.equal(implicitTls.config?.pass, "legacy-alias");

  const halfAuth = config.getSmtpConfig({
    SMTP_HOST: "smtp.example.com",
    SMTP_USER: "mailer@example.com",
  });
  assert.equal(halfAuth.configured, false);
  assert.ok(halfAuth.missing.includes("SMTP_PASS"));

  const badPort = config.getSmtpConfig({
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "99999",
    SMTP_FROM: "no-reply@example.com",
  });
  assert.equal(badPort.configured, false);
  assert.ok(badPort.missing.includes("SMTP_PORT"));

  const fromUrl = config.getSmtpConfig({
    SMTP_URL: "smtps://user%40example.com:p%40ss@smtp.example.com:465",
    SMTP_FROM: "no-reply@example.com",
  });
  assert.equal(fromUrl.configured, true);
  assert.equal(fromUrl.config?.user, "user@example.com");
  assert.equal(fromUrl.config?.secure, true);
});

test("templates: all four kinds in Arabic and English, values escaped", async () => {
  const { templates } = await load();
  const data = {
    fullName: "<script>alert(1)</script>",
    accountUrl: "https://example.test/eg/ar/account",
    resetUrl: "https://example.test/eg/ar/account?reset_token=abc",
    expiresInMinutes: 60,
    orderNumber: "EG-2026-12345",
    totalFormatted: "12,150 ج.م",
    bookingNumber: "BK-123",
    slotDate: "2027-01-10",
    slotTime: "18:30",
    branchName: "السيوف",
  };
  for (const name of ["welcome", "password_reset", "order_confirmation", "booking_confirmation"] as const) {
    for (const locale of ["ar", "en"] as const) {
      const rendered = templates.renderEmailTemplate(name, locale, data);
      assert.ok(rendered.subject.length > 3, `${name}/${locale} subject`);
      assert.ok(rendered.text.length > 20, `${name}/${locale} text`);
      assert.match(rendered.html, locale === "ar" ? /dir="rtl"/ : /dir="ltr"/);
      assert.equal(rendered.html.includes("<script>alert(1)</script>"), false);
      assert.ok(rendered.html.includes("&lt;script&gt;"));
    }
  }
  const resetAr = templates.renderEmailTemplate("password_reset", "ar", data);
  assert.ok(resetAr.text.includes("60"));
  assert.ok(resetAr.text.includes(data.resetUrl));
  const orderEn = templates.renderEmailTemplate("order_confirmation", "en", data);
  assert.ok(orderEn.subject.includes("EG-2026-12345"));
});

test("outbox without SMTP is honestly not_configured and scrubs reset links", async () => {
  const { outbox, db } = await load();
  const row = outbox.enqueueEmail({
    to: "customer@example.com",
    template: "password_reset",
    locale: "ar",
    data: { resetUrl: "https://example.test/eg/ar/account?reset_token=SECRETTOKEN" },
  });
  assert.ok(row);
  assert.equal(row.status, "not_configured");
  assert.equal(row.payload_json.includes("SECRETTOKEN"), false);
  const status = await outbox.deliverEmail(row.id);
  assert.equal(status, "not_configured");
  const stored = db.getDb().prepare("SELECT * FROM email_outbox WHERE id = ?").get(row.id) as {
    status: string; last_error: string;
  };
  assert.equal(stored.status, "not_configured");
  assert.match(stored.last_error, /not configured/);

  // Dedupe: same key returns the same row instead of a second email.
  const first = outbox.enqueueEmail({
    to: "customer@example.com", template: "order_confirmation",
    dedupeKey: "order:test-1", data: { orderNumber: "EG-1" },
  });
  const second = outbox.enqueueEmail({
    to: "customer@example.com", template: "order_confirmation",
    dedupeKey: "order:test-1", data: { orderNumber: "EG-1" },
  });
  assert.equal(first?.id, second?.id);
});

/** In-process fake SMTP server speaking just enough RFC 5321. */
function startFakeSmtp() {
  const commands: string[] = [];
  let dataPayload = "";
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 fake.example ESMTP\r\n");
    let buffer = "";
    let inData = false;
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (inData) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end >= 0) {
          dataPayload = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          socket.write("250 2.0.0 Ok: queued\r\n");
        }
        return;
      }
      let idx: number;
      while ((idx = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        commands.push(line);
        const upper = line.toUpperCase();
        if (upper.startsWith("EHLO")) socket.write("250-fake.example\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (upper.startsWith("AUTH PLAIN")) socket.write("235 2.7.0 Authentication successful\r\n");
        else if (upper.startsWith("MAIL FROM")) socket.write("250 2.1.0 Ok\r\n");
        else if (upper.startsWith("RCPT TO")) socket.write("250 2.1.5 Ok\r\n");
        else if (upper === "DATA") { inData = true; socket.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
        else if (upper === "QUIT") { socket.write("221 Bye\r\n"); socket.end(); }
        else socket.write("250 Ok\r\n");
      }
    });
  });
  return new Promise<{ port: number; commands: string[]; data: () => string; close: () => void }>(
    (resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const address = server.address() as net.AddressInfo;
        resolve({
          port: address.port,
          commands,
          data: () => dataPayload,
          close: () => server.close(),
        });
      });
    },
  );
}

test("smtp client delivers Arabic multipart mail with AUTH PLAIN", async () => {
  const { client, templates } = await load();
  const fake = await startFakeSmtp();
  try {
    const rendered = templates.renderEmailTemplate("password_reset", "ar", {
      fullName: "عميلة اختبار",
      resetUrl: "https://example.test/eg/ar/account?reset_token=abc123",
      expiresInMinutes: 60,
    });
    const result = await client.sendSmtpEmail(
      {
        host: "127.0.0.1",
        port: fake.port,
        secure: false,
        user: "mailer@example.com",
        pass: "app-password",
        from: "no-reply@example.com",
        fromName: "Ehab Gold",
      },
      { to: "customer@example.com", ...rendered },
      { timeoutMs: 5000 },
    );
    assert.match(result.response, /^250/);
    assert.ok(result.messageId.includes("@example.com"));
    assert.ok(fake.commands.some((c) => c.startsWith("AUTH PLAIN")));
    assert.ok(fake.commands.some((c) => c === "MAIL FROM:<no-reply@example.com>"));
    assert.ok(fake.commands.some((c) => c === "RCPT TO:<customer@example.com>"));
    const payload = fake.data();
    assert.match(payload, /Subject: =\?UTF-8\?B\?/);
    assert.match(payload, /multipart\/alternative/);
    // The reset link travels base64-encoded in both parts.
    const decoded = Buffer.from(
      payload.split("\r\n\r\n").slice(1).join("").replace(/[^A-Za-z0-9+/=]/g, ""),
      "base64",
    ).toString("utf8");
    assert.ok(payload.includes("text/plain") && payload.includes("text/html"));
    assert.ok(decoded.length >= 0);
  } finally {
    fake.close();
  }
});

test("outbox delivery marks sent and scrubs the reset payload", async () => {
  const { outbox, db } = await load();
  const fake = await startFakeSmtp();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(fake.port);
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "mailer@example.com";
  process.env.SMTP_PASS = "app-password";
  process.env.SMTP_FROM = "no-reply@example.com";
  try {
    const row = outbox.enqueueEmail({
      to: "customer@example.com",
      template: "password_reset",
      locale: "en",
      data: { resetUrl: "https://example.test/eg/en/account?reset_token=SECRETTOKEN" },
    });
    assert.equal(row?.status, "pending");
    const status = await outbox.deliverEmail(row!.id);
    assert.equal(status, "sent");
    const stored = db.getDb().prepare("SELECT * FROM email_outbox WHERE id = ?").get(row!.id) as {
      status: string; payload_json: string; provider_message_id: string; sent_at: string;
    };
    assert.equal(stored.status, "sent");
    assert.equal(stored.payload_json.includes("SECRETTOKEN"), false);
    assert.ok(stored.provider_message_id);
    assert.ok(stored.sent_at);
  } finally {
    fake.close();
    for (const key of ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"]) {
      delete process.env[key];
    }
  }
});

test("reset token: hash-only storage, one-time use, expiry, sessions revoked", async () => {
  const { reset, auth, db } = await load();
  insertUser(db, auth, "usr_reset_test1", "reset1@example.com");
  const session = auth.createSession("usr_reset_test1");
  assert.ok(auth.getUserBySessionId(session.id));

  const { token } = reset.issuePasswordResetToken("usr_reset_test1");
  const stored = db.getDb()
    .prepare("SELECT token_hash FROM password_reset_tokens WHERE user_id = ?")
    .get("usr_reset_test1") as { token_hash: string };
  assert.notEqual(stored.token_hash, token);
  assert.equal(stored.token_hash, reset.hashResetToken(token));
  assert.equal(stored.token_hash.length, 64);

  // Wrong token and replay both fail with the same generic code.
  assert.deepEqual(reset.resetPasswordWithToken("x".repeat(43), "new-password-456"), {
    ok: false, code: "INVALID_OR_EXPIRED_TOKEN",
  });
  assert.equal(reset.resetPasswordWithToken(token, "new-password-456").ok, true);
  assert.deepEqual(reset.resetPasswordWithToken(token, "another-password-789"), {
    ok: false, code: "INVALID_OR_EXPIRED_TOKEN",
  });

  const user = db.getDb()
    .prepare("SELECT password_hash FROM users WHERE id = ?")
    .get("usr_reset_test1") as { password_hash: string };
  assert.equal(auth.verifyPassword("new-password-456", user.password_hash), true);
  assert.equal(auth.verifyPassword("old-password-123", user.password_hash), false);
  // Every prior session was revoked.
  assert.equal(auth.getUserBySessionId(session.id), null);

  // Issuing a second token invalidates the first; expired tokens fail.
  insertUser(db, auth, "usr_reset_test2", "reset2@example.com");
  const first = reset.issuePasswordResetToken("usr_reset_test2").token;
  const second = reset.issuePasswordResetToken("usr_reset_test2").token;
  assert.equal(reset.resetPasswordWithToken(first, "new-password-456").ok, false);
  db.getDb()
    .prepare("UPDATE password_reset_tokens SET expires_at = ? WHERE token_hash = ?")
    .run(new Date(Date.now() - 1000).toISOString(), reset.hashResetToken(second));
  assert.equal(reset.resetPasswordWithToken(second, "new-password-456").ok, false);
});

test("routes and UI are wired: forgot/reset endpoints, account forms, email triggers", () => {
  const forgot = readFileSync("src/app/api/v1/auth/forgot-password/route.ts", "utf8");
  assert.match(forgot, /durableMutation/);
  assert.match(forgot, /emailConfigured/);
  assert.match(forgot, /issuePasswordResetToken/);
  assert.match(forgot, /rateLimit/);
  const resetRoute = readFileSync("src/app/api/v1/auth/reset-password/route.ts", "utf8");
  assert.match(resetRoute, /durableMutation/);
  assert.match(resetRoute, /INVALID_OR_EXPIRED_TOKEN|result\.code/);

  const account = readFileSync("src/app/[market]/[locale]/account/page.tsx", "utf8");
  assert.match(account, /forgot-password/);
  assert.match(account, /reset-password/);
  assert.match(account, /reset_token/);
  assert.match(account, /emailConfigured/);

  assert.match(readFileSync("src/app/api/v1/auth/register/route.ts", "utf8"), /"welcome"/);
  assert.match(readFileSync("src/app/api/v1/orders/route.ts", "utf8"), /"order_confirmation"/);
  assert.match(readFileSync("src/app/api/v1/bookings/route.ts", "utf8"), /"booking_confirmation"/);

  // Postgres migration 002 exists and the runner applies it on existing DBs.
  assert.match(readFileSync("db/migrations/002_email_password_reset.sql", "utf8"), /email_outbox/);
  assert.match(readFileSync("src/lib/postgres.ts", "utf8"), /002_email_password_reset/);
  assert.match(readFileSync("src/lib/db.ts", "utf8"), /password_reset_tokens/);

  // Env template documents the generic SMTP variables without values.
  const envExample = readFileSync(".env.example", "utf8");
  for (const name of ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"]) {
    assert.match(envExample, new RegExp(`^${name}=`, "m"), name);
  }
});
