"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, ShieldCheck } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { normalizePhone } from "@/lib/ux-forms";

const STEPS = ["awaiting_payment", "confirmed", "preparing", "ready", "shipped", "delivered"] as const;

export default function TrackPage() {
  const pathname = usePathname() ?? "/eg/ar/track";
  const parts = pathname.split("/");
  const base = parts.slice(0, 3).join("/") || "/eg/ar";
  const isAr = parts[2] !== "en";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<{ order: Record<string, unknown> } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const statusLabel = (s: string) =>
    ({
      awaiting_payment: t("بانتظار الدفع", "Awaiting payment"),
      confirmed: t("مؤكد", "Confirmed"),
      preparing: t("قيد التجهيز", "Preparing"),
      ready: t("جاهز للاستلام", "Ready for pickup"),
      shipped: t("تم الشحن", "Shipped"),
      delivered: t("تم التسليم", "Delivered"),
      collected: t("تم الاستلام", "Collected"),
      cancelled: t("ملغي", "Cancelled"),
      on_hold: t("موقوف مؤقتًا", "On hold"),
    })[s] ?? s;
  const payLabel = (s: string) =>
    ({
      created: t("لم يبدأ", "Not started"),
      pending: t("قيد المعالجة، ما تدفعش تاني", "Processing, do not pay again"),
      authorized: t("مصرح", "Authorized"),
      captured: t("مدفوع", "Paid"),
      partly_refunded: t("مسترد جزئيًا", "Partly refunded"),
      refunded: t("مسترد", "Refunded"),
      failed: t("فشل الدفع", "Payment failed"),
    })[s] ?? s;
  const nextStep = (s: string) =>
    ({
      awaiting_payment: t("الخطوة الجاية: أكمل الدفع من رابط الطلب أو تواصل مع الفرع، والطلب مش مؤكد قبل تأكيد الدفع.", "Next: complete payment from the order link or contact the branch; the order is not confirmed until payment is confirmed."),
      confirmed: t("الخطوة الجاية: الفرع بيجهز طلبك، وهنحدّث الحالة هنا.", "Next: the branch is preparing your order; status updates appear here."),
      preparing: t("الخطوة الجاية: التجهيز والفحص قبل الاستلام أو الشحن.", "Next: preparation and inspection before pickup or shipping."),
      ready: t("الخطوة الجاية: الاستلام من فرع السيوف برقم الطلب وإثبات شخصية.", "Next: collect from El-Seyouf with the order number and ID."),
      shipped: t("الخطوة الجاية: التسليم حسب منطقة التغطية المتفق عليها.", "Next: delivery within the agreed covered area."),
      delivered: t("تم التسليم. لو فيه مشكلة في القطعة تواصل مع الفرع برقم الطلب.", "Delivered. If anything is wrong with the piece, contact the branch with the order number."),
      collected: t("تم الاستلام. لو فيه مشكلة في القطعة تواصل مع الفرع برقم الطلب.", "Collected. If anything is wrong with the piece, contact the branch with the order number."),
      cancelled: t("الطلب ملغي. أي استرداد بيظهر في حالة الدفع، واسأل الفرع عن التفاصيل.", "This order is cancelled. Any refund shows in the payment status; ask the branch for details."),
      on_hold: t("الطلب موقوف مؤقتًا. تواصل مع الفرع برقم الطلب لمعرفة السبب.", "This order is on hold. Contact the branch with the order number for the reason."),
    })[s] ?? t("تواصل مع الفرع برقم الطلب.", "Contact the branch with the order number.");

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    const fe: Record<string, string> = {};
    if (orderNumber.trim().length < 4) fe.order = t("اكتب رقم الطلب كامل من رسالة التأكيد (بيبدأ بـ EG-).", "Enter the full order number from your confirmation (starts with EG-).");
    if (!normalizePhone(phone)) fe.phone = t("اكتب رقم الهاتف المسجل مع الطلب، مثال 01012345678.", "Enter the phone registered with the order, e.g. 01012345678.");
    setFieldErr(fe);
    if (Object.keys(fe).length) {
      document.getElementById(fe.order ? "track-order" : "track-phone")?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setErr(null);
    setResult(null);
    try {
      const res = await fetch("/api/v1/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: orderNumber.trim(), phone: normalizePhone(phone) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setErr(isAr ? json.messageAr || "تعذر التحقق من الطلب دلوقتي. حاول تاني بعد لحظات." : json.messageEn || "We could not verify the order right now. Try again shortly.");
      else setResult(json);
    } catch {
      setErr(t("الاتصال اتقطع قبل ما نتأكد. بياناتك لسه مكتوبة هنا، جرّب تاني لما الاتصال يرجع.", "The connection dropped before we could check. Your entries are still here; retry when it returns."));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const order = result?.order;
  const status = order ? String(order.status) : "";
  const stepIndex = status === "collected" ? STEPS.length - 1 : STEPS.indexOf(status as (typeof STEPS)[number]);
  const updated = order?.updated_at
    ? new Date(String(order.updated_at)).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })
    : null;

  return (
    <div className="container section-tight" style={{ maxWidth: 680 }}>
      <span className="eyebrow">{t("تتبع الطلب الآمن", "Secure order tracking")}</span>
      <h1 className="section-title mb-2">{t("تتبع طلبك برقم الطلب والهاتف", "Track your order with its number and phone")}</h1>
      <p className="text-sm text-secondary mb-6">
        {t(
          "لحماية خصوصيتك، لا يكفي رقم الطلب وحده، ورقم الهاتف بيتبعت في جسم الطلب مش في الرابط. رقم الطلب موجود في رسالة التأكيد والفاتورة (بيبدأ بـ EG-).",
          "For your privacy, the order number alone is not enough, and your phone is sent in the request body, never in the URL. The order number is on your confirmation and invoice (starts with EG-)."
        ).replace("لحماية", "لحماية")}
      </p>

      <form onSubmit={search} className="panel flex-col gap-3 mb-6 premium-form" noValidate aria-busy={busy}>
        <div className="field">
          <label className="field-label" htmlFor="track-order">{t("رقم الطلب *", "Order number *")}</label>
          <input id="track-order" className="input tabular" required dir="ltr" autoComplete="off" value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)} placeholder="EG-2026-12345"
            aria-invalid={Boolean(fieldErr.order)} aria-describedby={fieldErr.order ? "track-order-err" : undefined} />
          {fieldErr.order && <span id="track-order-err" className="field-error" role="alert">{fieldErr.order}</span>}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="track-phone">{t("رقم الهاتف المسجل مع الطلب *", "Phone registered with the order *")}</label>
          <input id="track-phone" className="input tabular" type="tel" inputMode="tel" required dir="ltr" autoComplete="tel" value={phone}
            onChange={(e) => setPhone(e.target.value)} placeholder="01012345678"
            onBlur={() => { const n = normalizePhone(phone); if (n) setPhone(n); }}
            aria-invalid={Boolean(fieldErr.phone)} aria-describedby={fieldErr.phone ? "track-phone-err" : undefined} />
          {fieldErr.phone && <span id="track-phone-err" className="field-error" role="alert">{fieldErr.phone}</span>}
        </div>
        <button type="submit" className="btn btn-dark" disabled={busy} aria-busy={busy}>
          <Search size={16} aria-hidden="true" /> {busy ? t("جار التحقق…", "Checking…") : t("تحقق وعرض الحالة", "Verify and show status")}
        </button>
        {busy && <span className="text-xs text-muted">{t("بنراجع الطلب، ما تدوسش تاني.", "Checking the order; do not tap again.")}</span>}
      </form>

      {err && (
        <div className="callout callout-error" role="alert">
          {err}{" "}
          <Link href={`${base}/contact`} className="btn-link">{t("تواصل مع فرع السيوف", "Contact El-Seyouf branch")}</Link>
        </div>
      )}
      {order && (
        <div className="panel" role="status">
          <div className="flex items-center gap-2 text-emerald mb-3 font-bold">
            <ShieldCheck size={18} aria-hidden="true" /> {t("تم التحقق من ملكية الطلب", "Order ownership verified")}
          </div>
          <div className="flex-col gap-2 text-sm">
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("رقم الطلب", "Order number")}</span><bdi className="tabular font-bold">{String(order.order_number)}</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("حالة الطلب", "Order status")}</span><span className="badge badge-gold">{statusLabel(status)}</span></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("حالة الدفع", "Payment status")}</span><span className="badge badge-emerald">{payLabel(String(order.payment_status))}</span></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("الإجمالي الثابت", "Locked total")}</span><bdi className="tabular font-bold">{formatMoney(Number(order.total_minor), isAr ? "ar" : "en")}</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("الفرع", "Branch")}</span><span>{isAr ? String(order.branch_name_ar ?? "") : String(order.branch_name_en ?? "")}</span></div>
            {updated && (
              <div className="flex justify-between gap-3 flex-wrap">
                <span>{t("آخر تحديث", "Last updated")}</span>
                <bdi className="tabular">{updated} {t("بتوقيت القاهرة", "Cairo time")}</bdi>
              </div>
            )}
          </div>
          {stepIndex >= 0 && (
            <ol className="track-timeline" aria-label={t("مراحل الطلب", "Order stages")}>
              {STEPS.map((s, i) => (
                <li key={s} className={i < stepIndex ? "done" : i === stepIndex ? "current" : ""} aria-current={i === stepIndex ? "step" : undefined}>
                  <span aria-hidden="true">{i < stepIndex ? "✓" : i + 1}</span> {statusLabel(s)}
                </li>
              ))}
            </ol>
          )}
          <p className="text-sm text-secondary mt-3">{nextStep(status)}</p>
          <Link href={`${base}/contact`} className="btn btn-outline btn-sm mt-2">
            {t("محتاج مساعدة في الطلب ده؟", "Need help with this order?")}
          </Link>
        </div>
      )}
    </div>
  );
}
