/**
 * Minimal generic SMTP client on node:net / node:tls (no dependency).
 * Supports implicit TLS (port 465), STARTTLS upgrade (port 587),
 * AUTH PLAIN and AUTH LOGIN, and multipart/alternative text+HTML mail
 * with RFC 2047 encoded subjects (Arabic subjects included).
 *
 * Error messages carry the SMTP reply code/text only, never credentials.
 */
import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";
import type { SmtpConfig } from "./smtp-config";

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface SmtpSendResult {
  messageId: string;
  /** Final DATA reply from the server, e.g. "250 2.0.0 Ok: queued". */
  response: string;
}

export class SmtpError extends Error {
  code: number | null;
  constructor(message: string, code: number | null = null) {
    super(message);
    this.name = "SmtpError";
    this.code = code;
  }
}

interface Reply {
  code: number;
  lines: string[];
  text: string;
}

const CRLF = "\r\n";

function encodeHeaderWord(value: string): string {
  // Plain ASCII without specials can go as-is; anything else (Arabic)
  // becomes RFC 2047 encoded-words, chunked so lines stay short.
  if (/^[\x20-\x7e]*$/.test(value) && !/[()<>[\]:;@\\,."]/.test(value)) return value;
  const words: string[] = [];
  let chunk = "";
  for (const ch of value) {
    if (Buffer.byteLength(chunk + ch, "utf8") > 42) {
      words.push(chunk);
      chunk = ch;
    } else {
      chunk += ch;
    }
  }
  if (chunk) words.push(chunk);
  return words
    .map((w) => `=?UTF-8?B?${Buffer.from(w, "utf8").toString("base64")}?=`)
    .join(`${CRLF} `);
}

function formatAddress(address: string, name: string | null): string {
  if (!name) return `<${address}>`;
  return `${encodeHeaderWord(name)} <${address}>`;
}

function base64Body(value: string): string {
  const b64 = Buffer.from(value.replace(/\r?\n/g, CRLF), "utf8").toString("base64");
  return b64.replace(/(.{76})/g, `$1${CRLF}`);
}

export function buildMimeMessage(
  config: Pick<SmtpConfig, "from" | "fromName">,
  email: OutgoingEmail,
  messageId: string,
  date = new Date(),
): string {
  const boundary = `eg_${crypto.randomBytes(12).toString("hex")}`;
  const headers = [
    `From: ${formatAddress(config.from, config.fromName)}`,
    `To: <${email.to}>`,
    `Subject: ${encodeHeaderWord(email.subject)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <${messageId}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(email.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(email.html),
    `--${boundary}--`,
    "",
  ];
  return [...headers, "", ...parts].join(CRLF);
}

/** Dot-stuffing for the DATA phase (RFC 5321 §4.5.2). */
export function dotStuff(message: string): string {
  return message.replace(/\r\n\./g, "\r\n..");
}

class SmtpConnection {
  private socket: net.Socket | tls.TLSSocket;
  private buffer = "";
  private waiters: Array<{
    resolve: (r: Reply) => void;
    reject: (e: Error) => void;
  }> = [];
  private pendingLines: string[] = [];
  private failure: Error | null = null;

  constructor(socket: net.Socket | tls.TLSSocket, private timeoutMs: number) {
    this.socket = socket;
    this.attach(socket);
  }

  private attach(socket: net.Socket | tls.TLSSocket) {
    socket.setEncoding("utf8");
    socket.setTimeout(this.timeoutMs);
    socket.on("data", (chunk: string) => this.onData(chunk));
    socket.on("timeout", () => this.fail(new SmtpError("SMTP connection timed out")));
    socket.on("error", (err) => this.fail(new SmtpError(`SMTP connection error: ${err.message}`)));
    socket.on("close", () => {
      if (this.waiters.length) this.fail(new SmtpError("SMTP connection closed unexpectedly"));
    });
  }

  private fail(err: Error) {
    if (!this.failure) this.failure = err;
    for (const w of this.waiters.splice(0)) w.reject(this.failure);
    this.socket.destroy();
  }

  private onData(chunk: string) {
    this.buffer += chunk;
    let idx: number;
    while ((idx = this.buffer.indexOf(CRLF)) >= 0) {
      const line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 2);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match) continue;
      this.pendingLines.push(match[3]);
      if (match[2] === " ") {
        const reply: Reply = {
          code: Number(match[1]),
          lines: this.pendingLines,
          text: this.pendingLines.join(" "),
        };
        this.pendingLines = [];
        const waiter = this.waiters.shift();
        if (waiter) waiter.resolve(reply);
      }
    }
  }

  readReply(): Promise<Reply> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  async command(line: string, expected: number[]): Promise<Reply> {
    if (this.failure) throw this.failure;
    this.socket.write(line + CRLF);
    const reply = await this.readReply();
    if (!expected.includes(reply.code)) {
      throw new SmtpError(`SMTP ${reply.code} ${reply.text}`.slice(0, 300), reply.code);
    }
    return reply;
  }

  async upgradeToTls(host: string): Promise<void> {
    const plain = this.socket as net.Socket;
    plain.removeAllListeners("data");
    plain.removeAllListeners("timeout");
    plain.removeAllListeners("error");
    plain.removeAllListeners("close");
    const secure = tls.connect({ socket: plain, servername: host });
    await new Promise<void>((resolve, reject) => {
      secure.once("secureConnect", resolve);
      secure.once("error", (err) =>
        reject(new SmtpError(`SMTP STARTTLS failed: ${err.message}`)),
      );
    });
    this.buffer = "";
    this.pendingLines = [];
    this.socket = secure;
    this.attach(secure);
  }

  close() {
    try {
      this.socket.write(`QUIT${CRLF}`);
    } catch {
      // already gone
    }
    this.socket.end();
  }
}

function connectSocket(config: SmtpConfig, timeoutMs: number): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const socket = config.secure
      ? tls.connect({ host: config.host, port: config.port, servername: config.host })
      : net.connect({ host: config.host, port: config.port });
    const onError = (err: Error) =>
      reject(new SmtpError(`SMTP connect failed: ${err.message}`));
    socket.once("error", onError);
    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      reject(new SmtpError("SMTP connection timed out"));
    });
    socket.once(config.secure ? "secureConnect" : "connect", () => {
      socket.removeListener("error", onError);
      resolve(socket);
    });
  });
}

export async function sendSmtpEmail(
  config: SmtpConfig,
  email: OutgoingEmail,
  opts: { timeoutMs?: number; heloName?: string } = {},
): Promise<SmtpSendResult> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const heloName = opts.heloName ?? "ehab-gold";
  const socket = await connectSocket(config, timeoutMs);
  const conn = new SmtpConnection(socket, timeoutMs);
  try {
    const greeting = await conn.readReply();
    if (greeting.code !== 220) {
      throw new SmtpError(`SMTP ${greeting.code} ${greeting.text}`.slice(0, 300), greeting.code);
    }
    let ehlo = await conn.command(`EHLO ${heloName}`, [250]);
    const extensions = ehlo.lines.join(" ").toUpperCase();

    if (!config.secure && extensions.includes("STARTTLS")) {
      await conn.command("STARTTLS", [220]);
      await conn.upgradeToTls(config.host);
      ehlo = await conn.command(`EHLO ${heloName}`, [250]);
    }

    if (config.user && config.pass) {
      const authLine = ehlo.lines.find((l) => /^AUTH\b/i.test(l)) ?? "";
      const mechanisms = authLine.toUpperCase();
      if (mechanisms.includes("PLAIN") || !authLine) {
        const token = Buffer.from(`\0${config.user}\0${config.pass}`, "utf8").toString("base64");
        await conn.command(`AUTH PLAIN ${token}`, [235]);
      } else if (mechanisms.includes("LOGIN")) {
        await conn.command("AUTH LOGIN", [334]);
        await conn.command(Buffer.from(config.user, "utf8").toString("base64"), [334]);
        await conn.command(Buffer.from(config.pass, "utf8").toString("base64"), [235]);
      } else {
        throw new SmtpError(`SMTP server offers no supported AUTH mechanism: ${authLine}`.slice(0, 300));
      }
    }

    await conn.command(`MAIL FROM:<${config.from}>`, [250]);
    await conn.command(`RCPT TO:<${email.to}>`, [250, 251]);
    await conn.command("DATA", [354]);
    const domain = config.from.split("@")[1] || "localhost";
    const messageId = `${crypto.randomBytes(12).toString("hex")}@${domain}`;
    const mime = buildMimeMessage(config, email, messageId);
    const final = await conn.command(`${dotStuff(mime)}${CRLF}.`, [250]);
    return { messageId, response: `${final.code} ${final.text}`.slice(0, 300) };
  } finally {
    conn.close();
  }
}
