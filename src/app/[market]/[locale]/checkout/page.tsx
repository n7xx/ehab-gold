"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Clock, AlertTriangle, CheckCircle2, CreditCard } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";

interface CheckoutItem {
  productId: string;
  variantId: string;
  unitId?: string | null;
  quantity: number;
  nameAr: string;
  nameEn: string;
  priceMinor: number;
}

export default function CheckoutPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const sp = useSearchParams();
  const router = useRouter();
  const { refreshCart, toast } = useStore();

  const buyNowId = sp.get("buyNow");
  const buyNowVarId = sp.get("variantId");
  const buyNowUnitId = sp.get("unitId");
  const buyNowQty = Number(sp.get("qty") || "1");

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [items, setItems] = useState<CheckoutItem[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("+2010");
  const [contactEmail, setContactEmail] = useState("");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [governorate, setGovernorate] = useState("الإسكندرية");
  const [street, setStreet] = useState("");
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Server Quote Lock
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [quoteExpiresAt, setQuoteExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [quoteCalc, setQuoteCalc] = useState<{
    metalTotalMinor: number;
    workmanshipTotalMinor: number;
    stonesTotalMinor: number;
    discountTotalMinor: number;
    deliveryMinor: number;
    giftWrapMinor: number;
    payableMinor: number;
    appliedCouponCode: string | null;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Order + Demonstration Payment
  const [createdOrder, setCreatedOrder] = useState<{ orderId: string; orderNumber: string; remainingDueMinor: number } | null>(null);
  const [simOutcome, setSimOutcome] = useState<"success" | "pending" | "fail" | "cancel" | "duplicate_webhook">("success");
  const [simResult, setSimResult] = useState<{ status?: string; paymentStatus?: string; providerReference?: string; invoiceNumber?: string | null; orderId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [rateStatus, setRateStatus] = useState<string>("live");

  useEffect(() => {
    params.then((p) => {
      setMCode("eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  useEffect(() => {
    fetch("/api/v1/rates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.active?.status) setRateStatus(d.active.status); })
      .catch(() => undefined);
  }, []);

  // Load items (either independent Buy Now or server Cart)
  useEffect(() => {
    const load = async () => {
      if (buyNowId) {
        const res = await fetch(`/api/v1/products/${encodeURIComponent(buyNowId)}`);
        if (res.ok) {
          const d = await res.json();
          const v = d.variants.find((x: { id: string }) => x.id === buyNowVarId) ?? d.variants[0];
          if (v) {
            setItems([{
              productId: d.product.id,
              variantId: v.id,
              unitId: buyNowUnitId || v.unitId,
              quantity: Math.max(1, buyNowQty),
              nameAr: d.product.nameAr,
              nameEn: d.product.nameEn,
              priceMinor: v.priceMinor * Math.max(1, buyNowQty),
            }]);
          }
        }
      } else {
        const res = await fetch("/api/v1/cart", { cache: "no-store" });
        if (res.ok) {
          const d = await res.json();
          setItems(d.lines ?? []);
          setCouponCode(d.couponCode ?? "");
        }
      }
    };
    load();
  }, [buyNowId, buyNowVarId, buyNowUnitId, buyNowQty]);

  // Live server-clock countdown (never resets on refresh!)
  useEffect(() => {
    if (!quoteExpiresAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(quoteExpiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [quoteExpiresAt]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  const fieldErrors = {
    name: contactName.trim().length < 2 ? (locale === "ar" ? "اكتبي الاسم الكامل" : "Enter your full name") : "",
    phone: contactPhone.replace(/[^\d+]/g, "").length < 10 ? (locale === "ar" ? "اكتبي رقم هاتف صحيح بكود الدولة" : "Enter a valid phone with country code") : "",
    email: contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail) ? (locale === "ar" ? "البريد الإلكتروني غير صحيح" : "Invalid email") : "",
    street: fulfillment === "delivery" && street.trim().length < 5 ? (locale === "ar" ? "اكتبي عنوان التوصيل بالتفصيل" : "Enter the delivery address") : "",
  };

  const issueQuote = async () => {
    setTouched({ name: true, phone: true, email: true, street: true });
    if (Object.values(fieldErrors).some(Boolean)) {
      setErrorMsg(isAr ? "راجعي الحقول المعلّمة بالأحمر قبل المتابعة." : "Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, unitId: i.unitId, quantity: i.quantity })),
          couponCode: couponCode || null,
          fulfillmentMethod: fulfillment,
          governorate: fulfillment === "delivery" ? governorate : undefined,
          giftWrap,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(isAr ? json.messageAr || "تعذر إصدار عرض السعر" : json.messageEn || "Could not issue quote");
        return;
      }
      setQuoteId(json.quoteId);
      setQuoteExpiresAt(json.expiresAt);
      setQuoteCalc(json.calculation);
      setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const placeOrder = async () => {
    if (!acceptedTerms) {
      setErrorMsg(isAr ? "يرجى تأكيد الموافقة على السعر والشروط قبل المتابعة." : "Please accept the quote and terms.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteId,
          fulfillmentMethod: fulfillment,
          governorate,
          shippingAddress: fulfillment === "delivery" ? { governorate, street } : undefined,
          contactName,
          contactPhone,
          contactEmail: contactEmail || undefined,
          giftWrap,
          giftMessage: giftMessage || undefined,
          acceptedTerms,
          clearCart: !buyNowId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(isAr ? json.messageAr || "حدث تعارض في المخزون أو السعر" : json.messageEn || "Stock or quote conflict");
        return;
      }
      setCreatedOrder({ orderId: json.orderId, orderNumber: json.orderNumber, remainingDueMinor: json.remainingDueMinor });
      await refreshCart();
      setStep(3);
    } finally {
      setBusy(false);
    }
  };


  const payWithPaymobSandbox = async () => {
    if (!createdOrder) return;
    setBusy(true); setErrorMsg(null);
    try {
      const res = await fetch("/api/payments/paymob/intention", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: createdOrder.orderId, idempotencyKey: `paymob_${createdOrder.orderId}_${Date.now()}`, market: "eg", locale }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.checkoutUrl) {
        setErrorMsg(isAr ? "الدفع التجريبي غير متاح حاليًا. لن يتم خصم أي مبلغ." : "Demonstration payment is currently unavailable. No amount will be charged.");
        return;
      }
      window.location.href = json.checkoutUrl;
    } finally { setBusy(false); }
  };

  const executeSimulatedPayment = async () => {
    if (!createdOrder) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const idemKey = simOutcome === "duplicate_webhook" ? `idem_${createdOrder.orderId}_dup` : `idem_${createdOrder.orderId}_${Date.now()}`;
      const res = await fetch(`/api/v1/orders/${createdOrder.orderId}/payment-attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: idemKey, outcome: simOutcome }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(isAr ? json.messageAr || "تعذرت المحاولة" : json.messageEn || "Attempt failed");
        return;
      }
      setSimResult({
        status: json.orderStatus,
        paymentStatus: json.paymentStatus,
        providerReference: json.providerReference,
        invoiceNumber: json.invoiceNumber,
        orderId: createdOrder.orderId,
      });
      if (json.paymentStatus === "captured") {
        toast(isAr ? "تم تأكيد الدفع في نسخة العرض وإصدار الفاتورة." : "Demonstration payment confirmed.", "success");
        router.push(`${base}/orders/${createdOrder.orderId}/confirmation`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container section-tight checkout-page">
      <div className="checkout-head">
        <span className="eyebrow">{isAr ? "إتمام الشراء" : "Secure Checkout"}</span>
        <h1 className="section-title">{isAr ? "مراجعة الطلب والدفع" : "Review and Pay"}</h1>
        <div className="checkout-steps">
          <span className={`checkout-step ${step === 1 ? "is-current" : "is-done"}`} aria-current={step === 1 ? "step" : undefined}>1. {isAr ? "التواصل والتسليم" : "Contact & Delivery"}</span>
          <span className={`checkout-step ${step === 2 ? "is-current" : step > 2 ? "is-done" : ""}`} aria-current={step === 2 ? "step" : undefined}>2. {isAr ? "تثبيت السعر والمراجعة" : "Quote Lock & Review"}</span>
          <span className={`checkout-step ${step === 3 ? "is-current" : ""}`} aria-current={step === 3 ? "step" : undefined}>3. {isAr ? "الدفع التجريبي" : "Demonstration Payment"}</span>
        </div>
      </div>

      {errorMsg && (
        <div className="callout callout-error mb-4" role="alert">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {items.length === 0 && step === 1 ? (
        <div className="panel checkout-empty">
          <p>{isAr ? "لا توجد قطع محددة للشراء حاليًا." : "No items selected for checkout."}</p>
          <Link href={`${base}/shop`} className="btn btn-dark btn-sm">{isAr ? "العودة للتسوق" : "Back to shop"}</Link>
        </div>
      ) : (
        <div className="split-layout checkout-layout">
          <div>
            {step === 1 && (
              <div className="panel checkout-panel">
                <h2 className="checkout-panel-title">{isAr ? "بيانات المستلم وطريقة الاستلام" : "Recipient & Fulfillment"}</h2>
                <div className="checkout-fields">
                  <div className="field">
                    <label className="field-label" htmlFor="co-name">{isAr ? "الاسم الكامل *" : "Full Name *"}</label>
                    <input id="co-name" className="input" autoComplete="name" aria-invalid={touched.name && !!fieldErrors.name} aria-describedby="co-name-err" value={contactName} onBlur={() => setTouched((t) => ({ ...t, name: true }))} onChange={(e) => setContactName(e.target.value)} placeholder={isAr ? "الاسم بالكامل" : "Full name"} />
                    {touched.name && fieldErrors.name && <p id="co-name-err" className="field-error" role="alert">{fieldErrors.name}</p>}
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="co-phone">{isAr ? "رقم الهاتف (بكود الدولة) *" : "Phone *"}</label>
                    <input id="co-phone" className="input tabular" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" aria-invalid={touched.phone && !!fieldErrors.phone} aria-describedby="co-phone-err" value={contactPhone} onBlur={() => setTouched((t) => ({ ...t, phone: true }))} onChange={(e) => setContactPhone(e.target.value)} />
                    {touched.phone && fieldErrors.phone && <p id="co-phone-err" className="field-error" role="alert">{fieldErrors.phone}</p>}
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="co-email">{isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}</label>
                    <input id="co-email" className="input" type="email" inputMode="email" autoComplete="email" dir="ltr" aria-invalid={touched.email && !!fieldErrors.email} aria-describedby="co-email-err" value={contactEmail} onBlur={() => setTouched((t) => ({ ...t, email: true }))} onChange={(e) => setContactEmail(e.target.value)} />
                    {touched.email && fieldErrors.email && <p id="co-email-err" className="field-error" role="alert">{fieldErrors.email}</p>}
                  </div>
                </div>

                <div className="field">
                  <label className="field-label">{isAr ? "طريقة الاستلام" : "Fulfillment Method"}</label>
                  <div className="checkout-options">
                    <button type="button" aria-pressed={fulfillment === "pickup"} className={`checkout-option ${fulfillment === "pickup" ? "is-selected" : ""}`} onClick={() => setFulfillment("pickup")}>
                      {isAr ? "استلام آمن من فرع السيوف (مجاني)" : "El-Seyouf Branch Pickup (Free)"}
                    </button>
                    <button type="button" aria-pressed={fulfillment === "delivery"} className={`checkout-option ${fulfillment === "delivery" ? "is-selected" : ""}`} onClick={() => setFulfillment("delivery")}>
                      {isAr ? "توصيل مؤمّن (150 ج.م)" : "Insured Delivery (150 EGP)"}
                    </button>
                  </div>
                </div>

                {fulfillment === "delivery" && (
                  <div className="checkout-fields checkout-fields--2">
                    <div className="field">
                      <label className="field-label">{isAr ? "المحافظة" : "Governorate"}</label>
                      <select className="select" value={governorate} onChange={(e) => setGovernorate(e.target.value)}>
                        <option value="الإسكندرية">{isAr ? "الإسكندرية (مغطاة)" : "Alexandria (Covered)"}</option>
                        <option value="القاهرة">{isAr ? "القاهرة (مغطاة)" : "Cairo (Covered)"}</option>
                        <option value="الجيزة">{isAr ? "الجيزة (مغطاة)" : "Giza (Covered)"}</option>
                        <option value="أسوان">{isAr ? "أسوان (غير مغطاة — لاختبار المنع)" : "Aswan (Uncovered Test)"}</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label">{isAr ? "الشارع والعقار والدور" : "Street & Building"}</label>
                      <input className="input" value={street} onChange={(e) => setStreet(e.target.value)} />
                    </div>
                  </div>
                )}

                <label className="checkout-check">
                  <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} />
                  <span>{isAr ? "إضافة تغليف هدية فاخر مع بطاقة دون إظهار السعر (+250 ج.م)" : "Luxury gift wrap with price-free card (+250 EGP)"}</span>
                </label>
                {giftWrap && (
                  <input className="input" value={giftMessage} onChange={(e) => setGiftMessage(e.target.value)} placeholder={isAr ? "رسالة الهدية..." : "Gift message..."} />
                )}

                <div className="field checkout-coupon">
                  <label className="field-label">{isAr ? "كوبون المصنعية إن وجد" : "Coupon Code"}</label>
                  <input className="input" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder={isAr ? "أدخل الكوبون إن وجد" : "Enter coupon if available"} />
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-lg checkout-cta"
                  disabled={busy} aria-busy={busy}
                  onClick={issueQuote}
                >
                  {isAr ? "إصدار عرض السعر المثبّت (5 دقائق)" : "Issue 5-Min Locked Quote"}
                </button>
              </div>
            )}

            {step === 2 && quoteCalc && (
              <div className="panel checkout-panel">
                <div className="checkout-quote-head">
                  <h2 className="checkout-panel-title">{isAr ? "مراجعة السعر المثبّت من الخادم" : "Server-Locked Quote Review"}</h2>
                  <span className={`badge ${secondsLeft > 60 ? "badge-emerald" : "badge-burgundy"}`}>
                    <Clock size={13} />
                    <bdi className="tabular">
                      {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                    </bdi>
                  </span>
                </div>

                <div className="panel-ivory checkout-quote">
                  <div className="checkout-quote-row"><span>{isAr ? "المعدن" : "Metal"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc.metalTotalMinor, locale)}</bdi></div>
                  <div className="checkout-quote-row"><span>{isAr ? "المصنعية" : "Workmanship"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc.workmanshipTotalMinor, locale)}</bdi></div>
                  <div className="checkout-quote-row"><span>{isAr ? "الفصوص" : "Stones"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc.stonesTotalMinor, locale)}</bdi></div>
                  {quoteCalc.discountTotalMinor > 0 && (
                    <div className="checkout-quote-row text-emerald"><span>{isAr ? `خصم (${quoteCalc.appliedCouponCode})` : "Discount"}</span><bdi className="tabular price-nowrap">−{formatMoney(quoteCalc.discountTotalMinor, locale)}</bdi></div>
                  )}
                  <div className="checkout-quote-row"><span>{isAr ? "التوصيل" : "Delivery"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc.deliveryMinor, locale)}</bdi></div>
                  {quoteCalc.giftWrapMinor > 0 && (
                    <div className="checkout-quote-row"><span>{isAr ? "تغليف الهدية" : "Gift Wrap"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc.giftWrapMinor, locale)}</bdi></div>
                  )}
                  <hr className="divider" />
                  <div className="checkout-quote-row checkout-quote-total">
                    <span>{isAr ? "المستحق النهائي" : "Total Payable"}</span>
                    <bdi className="tabular price-nowrap text-gold">{formatMoney(quoteCalc.payableMinor, locale)}</bdi>
                  </div>
                </div>

                <label className="checkout-check checkout-check--start">
                  <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
                  <span>
                    {isAr
                      ? "أوافق على تفاصيل الوزن والمصنعية وسياسة التسعير والإرجاع. نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية."
                      : "I accept the itemized quote and demonstration terms. No real payment will be collected."}
                  </span>
                </label>

                <div className="checkout-actions">
                  {secondsLeft === 0 ? (
                    <button type="button" className="btn btn-dark" onClick={issueQuote}>{isAr ? "حدّث السعر" : "Refresh Quote"}</button>
                  ) : (
                    <button type="button" className="btn btn-primary btn-lg checkout-cta checkout-pay-btn" disabled={busy || !acceptedTerms} onClick={placeOrder}>
                      {isAr ? <>تأكيد الطلب والمتابعة للدفع (<bdi className="tabular price-nowrap">{formatMoney(quoteCalc.payableMinor, locale)}</bdi>)</> : "Lock Unit & Continue to Payment"}
                    </button>
                  )}
                  <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>{isAr ? "رجوع" : "Back"}</button>
                </div>
              </div>
            )}

            {step === 3 && createdOrder && (
              <div className="panel checkout-panel">
                <div className="callout callout-warning text-sm">
                  <ShieldCheck size={18} />
                  <span>
                    {isAr
                      ? "الدفع التجريبي المحلي مفعّل — الدفع الحقيقي معطّل في بيئة العرض. لا تُدخل رقم بطاقة حقيقية."
                      : "Local Demonstration Payment active — live payments disabled. Never enter real card details."}
                  </span>
                </div>
                <h2 className="checkout-panel-title">
                  {isAr ? `الطلب ${createdOrder.orderNumber}` : `Order ${createdOrder.orderNumber}`}
                </h2>
                <button type="button" className="btn btn-dark btn-lg checkout-cta" disabled={busy} onClick={payWithPaymobSandbox}>
                  <CreditCard size={18} />
                  {isAr ? "إتمام الدفع التجريبي عبر Paymob — لن يتم خصم أي مبلغ حقيقي" : "Complete demonstration payment with Paymob — no real charge"}
                </button>
                <div className="field">
                  <label className="field-label">{isAr ? "اختر نتيجة الدفع في نسخة العرض:" : "Choose the demonstration payment outcome:"}</label>
                  <select className="select" value={simOutcome} onChange={(e) => setSimOutcome(e.target.value as typeof simOutcome)}>
                    <option value="success">{isAr ? "نجاح الدفع وإصدار الفاتورة" : "Payment Captured & Invoice Issued"}</option>
                    <option value="duplicate_webhook">{isAr ? "نجاح + إشعار ويب هوك مكرر (اختبار عدم التكرار)" : "Success + Duplicate Webhook Replay Test"}</option>
                    <option value="pending">{isAr ? "معلق (انتظار تأكيد البنك — لا تدفع مرتين)" : "Pending Bank Verification"}</option>
                    <option value="fail">{isAr ? "فشل العملية (رفض)" : "Payment Failed / Declined"}</option>
                    <option value="cancel">{isAr ? "إلغاء من العميل" : "Cancelled by User"}</option>
                  </select>
                </div>
                <button type="button" className="btn btn-primary btn-lg checkout-cta checkout-pay-btn" disabled={busy} onClick={executeSimulatedPayment}>
                  <CreditCard size={18} />
                  {isAr
                    ? <>إتمام دفع تجريبي بقيمة <bdi className="tabular price-nowrap">{formatMoney(createdOrder.remainingDueMinor, locale)}</bdi></>
                    : <>Simulate Paying <bdi className="tabular price-nowrap">{formatMoney(createdOrder.remainingDueMinor, locale)}</bdi></>}
                </button>

                {simResult && simResult.paymentStatus !== "captured" && (
                  <div className={`callout ${simResult.paymentStatus === "pending" ? "callout-warning" : "callout-error"}`}>
                    <div>
                      <strong>
                        {simResult.paymentStatus === "pending"
                          ? isAr ? "بنتأكد من البنك. ما تدفعش مرة تانية!" : "Verifying with bank. Do not pay again!"
                          : simResult.paymentStatus === "failed"
                          ? isAr ? "تعذر إتمام الدفع التجريبي. لم يتم خصم أي مبلغ." : "Demonstration payment could not be completed. No amount was charged."
                          : isAr ? "تم إلغاء المحاولة." : "Attempt cancelled."}
                      </strong>
                      <div className="text-xs mt-1">
                        {isAr ? "الرقم المرجعي:" : "Ref:"} <bdi>{simResult.providerReference}</bdi>
                      </div>
                      <div className="flex gap-2 mt-3">
                        <Link href={`${base}/orders/${simResult.orderId}/confirmation`} className="btn btn-dark btn-sm">
                          {isAr ? "صفحة حالة الطلب" : "View Order Status"}
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="sticky-summary panel checkout-summary">
            <h3 className="checkout-summary-title">{isAr ? "القطع المختارة" : "Items"}</h3>
            <div className="checkout-items">
              {items.map((it) => (
                <div key={it.productId + it.variantId} className="checkout-item">
                  <span className="checkout-item-name">{it.quantity}× {isAr ? it.nameAr : it.nameEn}</span>
                  {rateStatus === "demo" ? <span className="text-sm">{isAr ? "عند تحديث السوق" : "When market updates"}</span> : <bdi className="tabular price-nowrap font-semibold">{formatMoney(it.priceMinor, locale)}</bdi>}
                </div>
              ))}
            </div>
            {buyNowId && (
              <div className="badge badge-gold mt-3">
                <CheckCircle2 size={12} /> {isAr ? "شراء مستقل (لا يحذف سلتك الأخرى)" : "Separate Buy Now (Cart preserved)"}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
