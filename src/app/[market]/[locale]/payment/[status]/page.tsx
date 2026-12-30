import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hourglass,
  TimerOff,
  XCircle,
} from "lucide-react";
import { getDb, toPlain } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import PaymentStatusPoller from "../PaymentStatusPoller";
import { refreshTablesFromPostgres, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

const STATUSES = ["processing", "success", "failed", "pending", "cancelled", "expired"] as const;
type PaymentUiStatus = (typeof STATUSES)[number];

const COPY: Record<
  PaymentUiStatus,
  { title: string; body: string; tone: string; bg: string }
> = {
  processing: {
    title: "جاري تأكيد الدفع",
    body: "استلمنا رجوعك من صفحة الدفع، ولسه بنستنى التأكيد الرسمي من Paymob على الخادم. الرجوع من صفحة الدفع لوحده مش إثبات نجاح، فما تدفعش مرة تانية.",
    tone: "var(--amber)",
    bg: "var(--amber-bg)",
  },
  success: {
    title: "تم تأكيد الدفع بنجاح",
    body: "وصلنا تأكيد الدفع الرسمي من Paymob وتم تحديث طلبك. شكرا لثقتك في قصر مجوهرات إيهاب وأخواته.",
    tone: "var(--emerald)",
    bg: "var(--emerald-bg)",
  },
  failed: {
    title: "لم تكتمل عملية الدفع",
    body: "العملية اترفضت أو ما كملتش، ومفيش أي مبلغ اتخصم. تقدر تحاول مرة تانية أو تتواصل مع الفرع لإتمام الطلب.",
    tone: "var(--burgundy)",
    bg: "var(--burgundy-bg)",
  },
  pending: {
    title: "الدفع قيد المراجعة",
    body: "العملية لسه قيد التأكيد عند بوابة الدفع. هنحدث حالة طلبك أول ما يوصل التأكيد الرسمي، وما تدفعش مرة تانية قبل ما تظهر النتيجة.",
    tone: "var(--amber)",
    bg: "var(--amber-bg)",
  },
  cancelled: {
    title: "تم إلغاء عملية الدفع",
    body: "ألغيت عملية الدفع قبل إتمامها، ومفيش أي مبلغ اتخصم. طلبك لسه موجود وتقدر تكمل الدفع في أي وقت.",
    tone: "var(--ink-secondary)",
    bg: "var(--ivory-deep)",
  },
  expired: {
    title: "انتهت صلاحية رابط الدفع",
    body: "رابط الدفع ده ما بقاش صالح. ابدأ محاولة دفع جديدة من صفحة الطلب عشان يوصلك رابط حديث.",
    tone: "var(--burgundy)",
    bg: "var(--burgundy-bg)",
  },
};

const COPY_EN: Record<PaymentUiStatus, { title: string; body: string; tone: string; bg: string }> = {
  processing: { title: "Confirming your payment", body: "We received your return from the payment page and are still waiting for Paymob's official server confirmation. Returning from checkout alone is not proof of success, so please do not pay again.", tone: "var(--amber)", bg: "var(--amber-bg)" },
  success: { title: "Payment confirmed", body: "Paymob's official confirmation reached us and your order has been updated. Thank you for trusting EHAB GOLD.", tone: "var(--emerald)", bg: "var(--emerald-bg)" },
  failed: { title: "Payment not completed", body: "The payment was declined or did not finish, and no amount was charged. You can try again or contact the branch to complete your order.", tone: "var(--burgundy)", bg: "var(--burgundy-bg)" },
  pending: { title: "Payment under review", body: "The payment is still being confirmed by the gateway. We will update your order as soon as official confirmation arrives; please do not pay again before the result appears.", tone: "var(--amber)", bg: "var(--amber-bg)" },
  cancelled: { title: "Payment cancelled", body: "You cancelled before completing payment, and no amount was charged. Your order is still saved and you can complete payment at any time.", tone: "var(--ink-secondary)", bg: "var(--ivory-deep)" },
  expired: { title: "Payment link expired", body: "This payment link is no longer valid. Start a new payment attempt from your order page to receive a fresh link.", tone: "var(--burgundy)", bg: "var(--burgundy-bg)" },
};

function StatusIcon({ status, color }: { status: PaymentUiStatus; color: string }) {
  const props = { size: 44, color, strokeWidth: 1.6 } as const;
  switch (status) {
    case "success":
      return <CheckCircle2 {...props} />;
    case "failed":
      return <XCircle {...props} />;
    case "pending":
      return <Hourglass {...props} />;
    case "cancelled":
      return <AlertTriangle {...props} />;
    case "expired":
      return <TimerOff {...props} />;
    default:
      return <Clock {...props} />;
  }
}

/**
 * Payment status pages: /{market}/{locale}/payment/{status}?orderId=...
 * The displayed state is reconciled with the webhook-confirmed order state
 * whenever the viewer owns the order: a "success" URL alone never shows
 * success without a captured payment on the server.
 */
export default async function PaymentStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string; locale: string; status: string }>;
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { market, locale, status } = await params;
  const { orderId } = await searchParams;
  if (!STATUSES.includes(status as PaymentUiStatus)) notFound();
  const requested = status as PaymentUiStatus;
  const base = `/${market}/${locale}`;

  let effective: PaymentUiStatus = requested;
  let orderNumber: string | null = null;

  if (orderId) {
    // Read the webhook-confirmed state from Neon, not a stale instance copy.
    await refreshTablesFromPostgres(PAYMENT_REFRESH_TABLES).catch(() => undefined);
    const db = getDb();
    const order = toPlain<{
      id: string;
      order_number: string;
      owner_token: string;
      user_id: string | null;
      payment_status: string;
    }>(
      db
        .prepare(
          "SELECT id, order_number, owner_token, user_id, payment_status FROM orders WHERE id = ? OR order_number = ? LIMIT 1"
        )
        .get(orderId, orderId)
    );
    if (order) {
      const owner = await getOwnerToken();
      const user = await getSessionUser();
      const isStaff = user && ["admin", "sales", "finance"].includes(user.role);
      const owns = (owner && owner === order.owner_token) || (user && (user.id === order.user_id || isStaff));
      if (owns) {
        orderNumber = order.order_number;
        if (order.payment_status === "captured") effective = "success";
        else if (order.payment_status === "failed") effective = "failed";
        else if (order.payment_status === "voided") effective = "cancelled";
        else if (order.payment_status === "pending" || order.payment_status === "needs_review") {
          effective = requested === "processing" ? "processing" : "pending";
        } else if (requested === "success") {
          // Redirect claims success but the webhook has not confirmed it.
          effective = "processing";
        }
      } else if (requested === "success") {
        effective = "processing";
      }
    } else if (requested === "success") {
      effective = "processing";
    }
  } else if (requested === "success") {
    effective = "processing";
  }

  const isAr = locale !== "en";
  const copy = isAr ? COPY[effective] : COPY_EN[effective];
  const polling = effective === "processing" || effective === "pending";

  return (
    <main
      dir={isAr ? "rtl" : "ltr"}
      lang={isAr ? "ar" : "en"}
      style={{
        minHeight: "70vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 20px",
        background:
          "radial-gradient(900px 480px at 50% -10%, rgba(226,191,120,0.22), transparent 60%), var(--ivory)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 640,
          background: "var(--white)",
          border: "1px solid var(--border)",
          borderRadius: 24,
          padding: "40px 36px",
          textAlign: "center",
          boxShadow: "0 24px 60px rgba(39,33,27,0.10)",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "var(--charcoal)",
            color: "var(--champagne)",
            border: "1px solid var(--border-dark)",
            borderRadius: 999,
            padding: "7px 16px",
            fontSize: 13,
            fontWeight: 700,
            marginBottom: 28,
          }}
        >
          {isAr ? "نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية" : "Demonstration preview — no real payments are collected"}
        </div>

        <div
          style={{
            width: 92,
            height: 92,
            margin: "0 auto 22px",
            borderRadius: "50%",
            background: copy.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <StatusIcon status={effective} color={copy.tone} />
        </div>

        <h1
          style={{
            fontFamily: isAr ? "var(--font-display-ar)" : "var(--font-display-en)",
            fontSize: 34,
            lineHeight: 1.25,
            color: "var(--ink)",
            margin: "0 0 14px",
          }}
        >
          {copy.title}
        </h1>
        <p style={{ color: "var(--ink-secondary)", fontSize: 16, lineHeight: 1.9, margin: 0 }}>
          {copy.body}
        </p>

        {orderNumber && (
          <p style={{ color: "var(--ink-muted)", fontSize: 14, marginTop: 18 }}>
            {isAr ? "رقم الطلب:" : "Order number:"} <strong dir="ltr">{orderNumber}</strong>
          </p>
        )}

        {orderId && polling && (
          <PaymentStatusPoller orderId={orderId} base={base} active={polling} />
        )}

        <div
          style={{
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap",
            marginTop: 32,
          }}
        >
          {orderId && (
            <Link
              href={`${base}/orders/${encodeURIComponent(orderId)}/confirmation`}
              style={{
                background: "var(--charcoal)",
                color: "var(--champagne)",
                borderRadius: 999,
                padding: "13px 28px",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              {isAr ? "عرض تفاصيل الطلب" : "View order details"}
            </Link>
          )}
          <Link
            href={`${base}/shop`}
            style={{
              background: "transparent",
              color: "var(--ink)",
              border: "1px solid var(--border-strong)",
              borderRadius: 999,
              padding: "13px 28px",
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            {isAr ? "متابعة التسوق" : "Continue shopping"}
          </Link>
        </div>
      </section>
    </main>
  );
}
