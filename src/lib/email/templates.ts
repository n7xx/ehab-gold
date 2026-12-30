/**
 * Transactional email templates (Arabic / English).
 * Only facts passed in by the caller are rendered; no policy, price or
 * promise is invented here. All interpolated values are HTML-escaped.
 */

export type EmailLocale = "ar" | "en";
export type EmailTemplateName =
  | "welcome"
  | "password_reset"
  | "order_confirmation"
  | "booking_confirmation";

export interface EmailTemplateData {
  fullName?: string;
  /** Absolute account page URL. */
  accountUrl?: string;
  /** Absolute one-time password reset URL (password_reset only). */
  resetUrl?: string;
  /** Reset link lifetime in minutes (password_reset only). */
  expiresInMinutes?: number;
  orderNumber?: string;
  /** Pre-formatted total, e.g. "12,150 ج.م" / "EGP 12,150". */
  totalFormatted?: string;
  remainingFormatted?: string;
  bookingNumber?: string;
  slotDate?: string;
  slotTime?: string;
  branchName?: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

export function normalizeEmailLocale(value: unknown): EmailLocale {
  return value === "en" ? "en" : "ar";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface Copy {
  subject: string;
  heading: string;
  lines: string[];
  cta?: { label: string; url: string };
  footer: string;
}

function copyFor(
  template: EmailTemplateName,
  locale: EmailLocale,
  d: EmailTemplateData,
): Copy {
  const ar = locale === "ar";
  const name = d.fullName?.trim();
  const greet = name
    ? ar
      ? `أهلًا ${name}،`
      : `Hello ${name},`
    : ar
      ? "أهلًا بك،"
      : "Hello,";
  const footer = ar
    ? "قصر مجوهرات إيهاب وأخواته — رسالة تلقائية، من فضلك لا ترد عليها بكلمة مرورك أو بيانات بطاقتك."
    : "Ehab Gold — automated message. Please never reply with your password or card details.";

  switch (template) {
    case "welcome":
      return {
        subject: ar ? "أهلًا بك في قصر مجوهرات إيهاب" : "Welcome to Ehab Gold",
        heading: ar ? "تم إنشاء حسابك" : "Your account is ready",
        lines: [
          greet,
          ar
            ? "تم إنشاء حسابك بنجاح. تقدر تتابع طلباتك ومواعيدك وتشكيلات الشبكة المحفوظة من صفحة حسابك."
            : "Your account was created successfully. You can follow your orders, bookings and saved suites from your account page.",
        ],
        cta: d.accountUrl
          ? { label: ar ? "افتح حسابي" : "Open my account", url: d.accountUrl }
          : undefined,
        footer,
      };
    case "password_reset": {
      const minutes = d.expiresInMinutes ?? 60;
      return {
        subject: ar ? "إعادة تعيين كلمة المرور" : "Reset your password",
        heading: ar ? "إعادة تعيين كلمة المرور" : "Reset your password",
        lines: [
          greet,
          ar
            ? `وصلنا طلب لإعادة تعيين كلمة مرور حسابك. الرابط التالي صالح لمدة ${minutes} دقيقة ويُستخدم مرة واحدة فقط.`
            : `We received a request to reset your account password. The link below is valid for ${minutes} minutes and can be used once.`,
          ar
            ? "لو ما طلبتش إعادة التعيين، تجاهل الرسالة دي وكلمة مرورك هتفضل زي ما هي. ما تشاركش الرابط مع أي حد."
            : "If you did not request this, ignore this message and your password stays unchanged. Do not share the link with anyone.",
        ],
        cta: d.resetUrl
          ? { label: ar ? "تعيين كلمة مرور جديدة" : "Set a new password", url: d.resetUrl }
          : undefined,
        footer,
      };
    }
    case "order_confirmation": {
      const lines = [
        greet,
        ar
          ? `تم استلام طلبك رقم ${d.orderNumber ?? ""}.`
          : `We received your order ${d.orderNumber ?? ""}.`,
      ];
      if (d.totalFormatted) {
        lines.push(
          ar ? `إجمالي الطلب: ${d.totalFormatted}.` : `Order total: ${d.totalFormatted}.`,
        );
      }
      if (d.remainingFormatted) {
        lines.push(
          ar
            ? `المتبقي المستحق: ${d.remainingFormatted}.`
            : `Remaining due: ${d.remainingFormatted}.`,
        );
      }
      lines.push(
        ar
          ? "تقدر تتابع حالة الطلب من صفحة حسابك برقم الطلب."
          : "You can follow the order status from your account page using the order number.",
      );
      return {
        subject: ar
          ? `تأكيد استلام طلبك ${d.orderNumber ?? ""}`.trim()
          : `Order received ${d.orderNumber ?? ""}`.trim(),
        heading: ar ? "تم استلام طلبك" : "Order received",
        lines,
        cta: d.accountUrl
          ? { label: ar ? "متابعة الطلب" : "Track my order", url: d.accountUrl }
          : undefined,
        footer,
      };
    }
    case "booking_confirmation": {
      const when = [d.slotDate, d.slotTime].filter(Boolean).join(ar ? " الساعة " : " at ");
      const lines = [
        greet,
        ar
          ? `تم تأكيد موعد زيارتك رقم ${d.bookingNumber ?? ""}.`
          : `Your visit booking ${d.bookingNumber ?? ""} is confirmed.`,
      ];
      if (when) lines.push(ar ? `الموعد: ${when}.` : `When: ${when}.`);
      if (d.branchName) lines.push(ar ? `الفرع: ${d.branchName}.` : `Branch: ${d.branchName}.`);
      lines.push(
        ar
          ? "للتعديل أو الإلغاء تواصل مع الفرع برقم الحجز."
          : "To change or cancel, contact the branch with your booking reference.",
      );
      return {
        subject: ar
          ? `تأكيد موعد زيارتك ${d.bookingNumber ?? ""}`.trim()
          : `Visit booking confirmed ${d.bookingNumber ?? ""}`.trim(),
        heading: ar ? "موعدك مؤكد" : "Booking confirmed",
        lines,
        cta: d.accountUrl
          ? { label: ar ? "عرض مواعيدي" : "View my bookings", url: d.accountUrl }
          : undefined,
        footer,
      };
    }
  }
}

export function renderEmailTemplate(
  template: EmailTemplateName,
  locale: EmailLocale,
  data: EmailTemplateData,
): RenderedEmail {
  const copy = copyFor(template, locale, data);
  const dir = locale === "ar" ? "rtl" : "ltr";
  const align = locale === "ar" ? "right" : "left";

  const textLines = [copy.heading, "", ...copy.lines];
  if (copy.cta) textLines.push("", `${copy.cta.label}: ${copy.cta.url}`);
  textLines.push("", copy.footer);
  const text = textLines.join("\n");

  const paragraphs = copy.lines
    .map((line) => `<p style="margin:0 0 14px;line-height:1.8">${escapeHtml(line)}</p>`)
    .join("");
  const cta = copy.cta
    ? `<p style="margin:22px 0"><a href="${escapeHtml(copy.cta.url)}" style="display:inline-block;background:#3d2c12;color:#f5e9d0;text-decoration:none;padding:12px 26px;border-radius:8px;font-weight:bold">${escapeHtml(copy.cta.label)}</a></p>
       <p style="margin:0 0 14px;font-size:13px;color:#6b5d45;word-break:break-all" dir="ltr">${escapeHtml(copy.cta.url)}</p>`
    : "";
  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<body style="margin:0;padding:24px;background:#faf6ec;font-family:Tahoma,Arial,sans-serif;color:#2b2113">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7dcc3;border-radius:14px;padding:30px;text-align:${align}">
    <div style="font-size:13px;letter-spacing:1px;color:#97793f;margin-bottom:6px">${locale === "ar" ? "قصر مجوهرات إيهاب وأخواته" : "EHAB GOLD"}</div>
    <h1 style="font-size:22px;margin:0 0 18px;color:#3d2c12">${escapeHtml(copy.heading)}</h1>
    ${paragraphs}
    ${cta}
    <hr style="border:none;border-top:1px solid #eee2c8;margin:24px 0 14px">
    <p style="margin:0;font-size:12px;color:#8a7a5c;line-height:1.7">${escapeHtml(copy.footer)}</p>
  </div>
</body>
</html>`;
  return { subject: copy.subject, text, html };
}
