"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Clock, AlertTriangle, CheckCircle2, CreditCard } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { useStore } from "@/components/StoreProvider";
import { couponStatusMessage, isPurchasableAvailability, pairCustomizationLines, type CouponStatus } from "@/lib/ux-integrity";

interface CheckoutItem {
  productId: string;
  variantId: string;
  unitId?: string | null;
  quantity: number;
  nameAr: string;
  nameEn: string;
  slug?: string;
  variantLabelAr?: string;
  variantLabelEn?: string;
  isPairBands?: boolean;
  pieceCount?: number;
  totalPieces?: number;
  unitPriceMinor?: number;
  priceMinor: number;
  options?: Record<string, unknown>;
  customizationValid?: boolean;
  purchasable?: boolean;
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
  const buyNowQtyRaw = Number(sp.get("qty") || "1");
  const buyNowQty = Number.isInteger(buyNowQtyRaw) ? Math.min(50, Math.max(1, buyNowQtyRaw)) : 1;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [items, setItems] = useState<CheckoutItem[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponStatus, setCouponStatus] = useState<CouponStatus>("none");
  const [itemsError, setItemsError] = useState<string | null>(null);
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
  const [rateFreshness, setRateFreshness] = useState<string>("live");
  const [rateRecordedAt, setRateRecordedAt] = useState<string | null>(null);
  const quoteKeysRef = useRef<Map<string, string>>(new Map());
  const draftLoadedRef = useRef(false);

  useEffect(() => {
    params.then((p) => {
      setMCode("eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  // UX-043: refresh / locale switch keeps the checkout draft in this tab.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
    try {
      const raw = sessionStorage.getItem("eg_checkout_draft_v1");
      if (raw) {
        const d = JSON.parse(raw) as Record<string, unknown>;
        if (typeof d.contactName === "string") setContactName(d.contactName);
        if (typeof d.contactPhone === "string") setContactPhone(d.contactPhone);
        if (typeof d.contactEmail === "string") setContactEmail(d.contactEmail);
        if (d.fulfillment === "delivery" || d.fulfillment === "pickup") setFulfillment(d.fulfillment);
        if (typeof d.governorate === "string") setGovernorate(d.governorate);
        if (typeof d.street === "string") setStreet(d.street);
        if (typeof d.giftWrap === "boolean") setGiftWrap(d.giftWrap);
        if (typeof d.giftMessage === "string") setGiftMessage(d.giftMessage);
        if (typeof d.couponCode === "string" && !buyNowId) setCouponCode(d.couponCode);
      }
    } catch { /* draft is best-effort */ }
    draftLoadedRef.current = true;
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftLoadedRef.current) return;
    try {
      sessionStorage.setItem("eg_checkout_draft_v1", JSON.stringify({
        contactName, contactPhone, contactEmail, fulfillment, governorate, street, giftWrap, giftMessage, couponCode,
      }));
    } catch { /* ignore storage limits */ }
  }, [contactName, contactPhone, contactEmail, fulfillment, governorate, street, giftWrap, giftMessage, couponCode]);

  useEffect(() => {
    fetch("/api/v1/rates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.active?.status) setRateStatus(d.active.status);
        if (d?.freshness) setRateFreshness(d.freshness);
        if (d?.active?.recorded_at) setRateRecordedAt(d.active.recorded_at);
      })
      .catch(() => undefined);
  }, []);

  // Load items (either independent Buy Now or server Cart)
  useEffect(() => {
    const load = async () => {
      if (buyNowId) {
        const res = await fetch(`/api/v1/products/${encodeURIComponent(buyNowId)}`);
        if (!res.ok) { setItemsError("not_found"); return; }
        const d = await res.json();
        const v = d.variants.find((x: { id: string }) => x.id === buyNowVarId);
        if (!v || (buyNowUnitId && buyNowUnitId !== v.unitId)) { setItemsError("variant_unavailable"); return; }
        if (!isPurchasableAvailability(v.availabilityState)) { setItemsError(v.availabilityState === "transfer" ? "transfer" : "sold_out"); return; }
        if (d.product.isPairBands) { setItemsError("pair_sizes_required"); return; }
        const qty = d.product.isStandardQty ? Math.min(buyNowQty, v.maxQty || 1) : 1;
        setItems([{
          productId: d.product.id,
          variantId: v.id,
          unitId: v.unitId,
          quantity: qty,
          nameAr: d.product.nameAr,
          nameEn: d.product.nameEn,
          slug: d.product.slug,
          variantLabelAr: v.labelAr,
          variantLabelEn: v.labelEn,
          isPairBands: d.product.isPairBands,
          pieceCount: d.product.pieceCount,
          totalPieces: d.product.pieceCount * qty,
          unitPriceMinor: v.priceMinor,
          priceMinor: v.priceMinor * qty,
          options: {},
          customizationValid: true,
          purchasable: true,
        }]);
      } else {
        const res = await fetch("/api/v1/cart", { cache: "no-store" });
        if (res.ok) {
          const d = await res.json();
          setItems(d.lines ?? []);
          setCouponCode(d.couponCode ?? "");
          setCouponStatus(d.couponStatus ?? "none");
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

  // EG-002/EG-058: only a fresh real rate (or labelled sandbox) may issue
  // a quote. Stale/paused/demo blocks the action in UI; server re-checks.
  const pricingBlocked = rateFreshness !== "live" && rateFreshness !== "sandbox";
  // EG-008: live estimated summary from the first step, replaced by the
  // server-locked quote numbers once issued. Delivery/gift defaults match
  // the server settings shown in the options; the quote governs finally.
  const itemsSubtotalMinor = items.reduce((a, i) => a + i.priceMinor, 0);
  const coveredGovernorates = ["الإسكندرية", "القاهرة", "الجيزة"];
  const deliveryUncovered = fulfillment === "delivery" && !coveredGovernorates.includes(governorate);
  const estDeliveryMinor = fulfillment === "delivery" && !deliveryUncovered ? 15000 : 0;
  const estGiftWrapMinor = giftWrap ? 25000 : 0;
  const estTotalMinor = itemsSubtotalMinor + estDeliveryMinor + estGiftWrapMinor;
  const deliveryOverCap = fulfillment === "delivery" && !deliveryUncovered && estTotalMinor > 15000000;
  const deliveryBlocked = deliveryUncovered || deliveryOverCap;
  const itemsBlocked = Boolean(itemsError) || items.some((i) => i.purchasable === false || i.customizationValid === false);
  const quoteItemsMinor = quoteCalc
    ? quoteCalc.metalTotalMinor + quoteCalc.workmanshipTotalMinor + quoteCalc.stonesTotalMinor - quoteCalc.discountTotalMinor
    : null;
  const priceChangedMinor = quoteItemsMinor !== null ? quoteItemsMinor - itemsSubtotalMinor : 0;

  const fieldErrors = {
    name: contactName.trim().length < 2 ? (locale === "ar" ? "اكتبي الاسم الكامل" : "Enter your full name") : "",
    phone: contactPhone.replace(/[^\d+]/g, "").length < 10 ? (locale === "ar" ? "اكتبي رقم هاتف صحيح بكود الدولة" : "Enter a valid phone with country code") : "",
    email: contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail) ? (locale === "ar" ? "البريد الإلكتروني غير صحيح" : "Invalid email") : "",
    street: fulfillment === "delivery" && street.trim().length < 5 ? (locale === "ar" ? "اكتبي عنوان التوصيل بالتفصيل" : "Enter the delivery address") : "",
  };

  const issueQuote = async () => {
    if (busy) return;
    if (itemsBlocked) {
      setErrorMsg(isAr ? "في قطعة غير قابلة للشراء أو مقاساتها ناقصة. راجع السلة أو صفحة القطعة قبل إصدار عرض السعر." : "An item is not purchasable or its sizes are incomplete. Review the bag or product page before issuing a quote.");
      return;
    }
    if (deliveryBlocked) {
      setErrorMsg(deliveryUncovered
        ? (isAr ? "التوصيل غير متاح للمحافظة دي. اختار الاستلام من الفرع أو منطقة مغطاة." : "Delivery is unavailable in this governorate. Choose pickup or a covered area.")
        : (isAr ? "قيمة الطلب تتجاوز سقف تأمين الشحن. اختر الاستلام الآمن من فرع السيوف." : "Order value exceeds the insured shipping limit. Choose El-Seyouf pickup."));
      return;
    }
    if (pricingBlocked) {
      setErrorMsg(isAr ? "التسعير متوقف مؤقتًا أو السعر قديم. لا يمكن إصدار عرض سعر مثبت الآن." : "Pricing is paused or stale. A locked quote cannot be issued now.");
      return;
    }
    setTouched({ name: true, phone: true, email: true, street: true });
    if (Object.values(fieldErrors).some(Boolean)) {
      setErrorMsg(isAr ? "راجعي الحقول المعلّمة بالأحمر قبل المتابعة." : "Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setCouponStatus(couponCode.trim() ? "checking" : "none");
    try {
      const signature = JSON.stringify({
        items: items.map((i) => [i.productId, i.variantId, i.unitId, i.quantity, i.options ?? {}]),
        couponCode: couponCode.trim().toUpperCase(), fulfillment, governorate: fulfillment === "delivery" ? governorate : "", giftWrap,
      });
      let idempotencyKey = quoteKeysRef.current.get(signature);
      if (!idempotencyKey) {
        idempotencyKey = `quote_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        quoteKeysRef.current.set(signature, idempotencyKey);
      }
      const res = await fetch("/api/v1/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, unitId: i.unitId, quantity: i.quantity, options: i.options ?? {} })),
          couponCode: couponCode || null,
          fulfillmentMethod: fulfillment,
          governorate: fulfillment === "delivery" ? governorate : undefined,
          giftWrap,
          idempotencyKey,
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
      setCouponStatus(json.couponStatus ?? "none");
      setAcceptedTerms(false);
      setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const placeOrder = async () => {
    if (busy) return;
    if (!quoteId || secondsLeft <= 0) {
      setErrorMsg(isAr ? "انتهت صلاحية عرض السعر. حدّث السعر قبل تأكيد الطلب." : "The quote has expired. Refresh the price before confirming.");
      return;
    }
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
          idempotencyKey: `order_${quoteId}`,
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

      {pricingBlocked && step === 1 && (
        <div className="callout callout-error mb-4" role="alert">
          <AlertTriangle size={18} />
          <span>
            {isAr
              ? "السعر الحي غير متاح أو قديم حاليًا، فإصدار عرض السعر المثبت متوقف. بياناتك واختياراتك محفوظة، ويمكنك حجز زيارة للفرع."
              : "Live pricing is unavailable or stale, so issuing a locked quote is paused. Your details and selections are preserved; you can book a showroom visit."}
          </span>
          <Link href={`${base}/book?service=general_visit`} className="btn btn-outline btn-sm">
            {isAr ? "حجز زيارة" : "Book a visit"}
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="callout callout-error mb-4" role="alert">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {items.length === 0 && step === 1 ? (
        <div className="panel checkout-empty" role={itemsError ? "alert" : undefined}>
          <p>{itemsError === "transfer"
            ? (isAr ? "القطعة دي محتاجة تأكيد نقلها لفرع السيوف قبل الشراء، فمش هينفع تكمل لعرض السعر." : "This piece requires confirmed transfer to El-Seyouf before purchase, so it cannot continue to a quote.")
            : itemsError === "pair_sizes_required"
              ? (isAr ? "زوج الدبل محتاج تحديد مقاسين ونقشين من صفحة القطعة قبل الشراء." : "The band pair needs both sizes and engravings chosen on the product page first.")
              : itemsError
                ? (isAr ? "المقاس واللون اللي اخترتهم مش متاحين حاليًا، ومستبدلناهمش بصمت. ارجع للقطعة واختار بديل أو اطلب تنبيه." : "Your selected size and color are unavailable and were not silently substituted. Return to the piece and choose an alternative or set an alert.")
                : (isAr ? "لا توجد قطع محددة للشراء حاليًا." : "No items selected for checkout.")}</p>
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
                      <label className="field-label" htmlFor="co-governorate">{isAr ? "المحافظة" : "Governorate"}</label>
                      <select id="co-governorate" className="select" value={governorate} onChange={(e) => setGovernorate(e.target.value)}>
                        <option value="الإسكندرية">{isAr ? "الإسكندرية (مغطاة)" : "Alexandria (Covered)"}</option>
                        <option value="القاهرة">{isAr ? "القاهرة (مغطاة)" : "Cairo (Covered)"}</option>
                        <option value="الجيزة">{isAr ? "الجيزة (مغطاة)" : "Giza (Covered)"}</option>
                        <option value="أسوان">{isAr ? "أسوان (غير مغطاة — لاختبار المنع)" : "Aswan (Uncovered Test)"}</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="co-street">{isAr ? "الشارع والعقار والدور" : "Street & Building"}</label>
                      <input id="co-street" className="input" autoComplete="street-address" aria-invalid={touched.street && !!fieldErrors.street} aria-describedby="co-street-err" value={street} onBlur={() => setTouched((t) => ({ ...t, street: true }))} onChange={(e) => setStreet(e.target.value)} />
                      {touched.street && fieldErrors.street && <p id="co-street-err" className="field-error" role="alert">{fieldErrors.street}</p>}
                    </div>
                  </div>
                )}

                {deliveryBlocked && (
                  <div className="callout callout-warning mb-4" role="alert">
                    <span>{deliveryUncovered
                      ? (isAr ? "التوصيل غير متاح للمحافظة دي. اختار الاستلام من الفرع أو منطقة مغطاة، ومش هيتحسب توصيل ولا هيصدر عرض سعر للتوصيل." : "Delivery is unavailable in this governorate. Choose pickup or a covered area; no delivery fee or delivery quote will be issued.")
                      : (isAr ? "قيمة الطلب تتجاوز سقف تأمين الشحن (150,000 ج.م). اختر الاستلام الآمن من فرع السيوف." : "Order value exceeds the insured shipping limit (EGP 150,000). Choose El-Seyouf pickup.")}</span>
                    <button type="button" className="btn-link" onClick={() => setFulfillment("pickup")}>{isAr ? "اختيار الاستلام من الفرع" : "Choose branch pickup"}</button>
                  </div>
                )}

                <label className="checkout-check">
                  <input type="checkbox" checked={giftWrap} onChange={(e) => { setGiftWrap(e.target.checked); if (!e.target.checked) setGiftMessage(""); }} />
                  <span>{isAr ? "إضافة تغليف هدية فاخر مع بطاقة دون إظهار السعر (+250 ج.م)" : "Luxury gift wrap with price-free card (+250 EGP)"}</span>
                </label>
                {giftWrap && (
                  <div className="field">
                    <label className="field-label" htmlFor="co-gift-message">{isAr ? "رسالة الهدية" : "Gift message"}</label>
                    <input id="co-gift-message" className="input" value={giftMessage} onChange={(e) => setGiftMessage(e.target.value)} placeholder={isAr ? "رسالة الهدية..." : "Gift message..."} />
                  </div>
                )}

                <div className="field checkout-coupon">
                  <label className="field-label" htmlFor="co-coupon">{isAr ? "كوبون المصنعية إن وجد" : "Coupon Code"}</label>
                  <input id="co-coupon" className="input" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder={isAr ? "أدخل الكوبون إن وجد" : "Enter coupon if available"} />
                </div>

                {couponStatus !== "none" && (
                  <div className={`callout ${couponStatus === "applied" ? "callout-success" : "callout-warning"} mb-4`} role="status">
                    <span>{couponStatusMessage(couponStatus, locale, couponCode.trim().toUpperCase())}</span>
                    {couponCode && couponStatus !== "checking" && (
                      <button type="button" className="btn-link" onClick={() => { setCouponCode(""); setCouponStatus("none"); }}>{isAr ? "إزالة الكوبون" : "Remove coupon"}</button>
                    )}
                  </div>
                )}
                {itemsBlocked && items.length > 0 && (
                  <div className="callout callout-warning mb-4" role="alert">
                    <span>{isAr ? "في قطعة غير قابلة للشراء أو مقاساتها ناقصة، فإصدار عرض السعر متوقف لحد ما تتصلح في السلة." : "An item is not purchasable or its sizes are incomplete, so quote issuing is paused until it is fixed in the bag."}</span>
                    <Link href={`${base}/cart`} className="btn-link">{isAr ? "مراجعة السلة" : "Review bag"}</Link>
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary btn-lg checkout-cta"
                  disabled={busy || pricingBlocked || deliveryBlocked || itemsBlocked} aria-busy={busy}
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

                {priceChangedMinor !== 0 && (
                  <div className="callout callout-warning text-sm mb-4" role="status">
                    <span>
                      {isAr
                        ? `تغير سعر القطع منذ فتح السلة: كان ${formatMoney(itemsSubtotalMinor, locale)} وأصبح ${formatMoney(quoteItemsMinor ?? 0, locale)} (الفرق ${priceChangedMinor > 0 ? "+" : "−"}${formatMoney(Math.abs(priceChangedMinor), locale)}). لن يتم تأكيد الطلب إلا بموافقتك على السعر المثبت الجديد.`
                        : `Item prices changed since the bag was opened: ${formatMoney(itemsSubtotalMinor, locale)} → ${formatMoney(quoteItemsMinor ?? 0, locale)} (${priceChangedMinor > 0 ? "+" : "−"}${formatMoney(Math.abs(priceChangedMinor), locale)}). The order is confirmed only with your acceptance of the new locked price.`}
                    </span>
                  </div>
                )}

                {secondsLeft === 0 && (
                  <div className="callout callout-warning mb-4" role="alert">
                    <span>{isAr ? "انتهت مدة تثبيت السعر. سلتك موجودة؛ راجع السعر الجديد الأول قبل الدفع." : "Your locked price expired. Your bag is saved; review the new price before paying."}</span>
                  </div>
                )}
                {couponStatus !== "none" && couponStatus !== "applied" && (
                  <div className="callout callout-warning mb-4" role="status"><span>{couponStatusMessage(couponStatus, locale, couponCode.trim().toUpperCase())}</span></div>
                )}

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
                  <span className="checkout-item-name">
                    {it.quantity}× {isAr ? it.nameAr : it.nameEn}
                    {(isAr ? it.variantLabelAr : it.variantLabelEn) ? ` • ${isAr ? it.variantLabelAr : it.variantLabelEn}` : ""}
                    {(it.pieceCount ?? 1) > 1 ? (isAr ? ` • ${it.totalPieces ?? it.quantity} قطعة فعلية` : ` • ${it.totalPieces ?? it.quantity} physical pieces`) : ""}
                    {it.isPairBands && pairCustomizationLines(it.options, locale).map((line) => <span key={line} className="block text-sm">{line}</span>)}
                    {it.quantity > 1 && it.unitPriceMinor !== undefined && rateStatus !== "demo" && (
                      <span className="block text-sm tabular">{isAr ? "سعر الوحدة" : "Unit price"} {formatMoney(it.unitPriceMinor, locale)} × {it.quantity}</span>
                    )}
                  </span>
                  {rateStatus === "demo" ? <span className="text-sm">{isAr ? "عند تحديث السوق" : "When market updates"}</span> : <bdi className="tabular price-nowrap font-semibold">{formatMoney(it.priceMinor, locale)}</bdi>}
                </div>
              ))}
            </div>
            <div className="checkout-quote mt-4" aria-live="polite">
              <div className="checkout-quote-row"><span>{isAr ? "مجموع القطع" : "Items subtotal"}</span>{pricingBlocked && !quoteCalc ? <span className="text-sm">{isAr ? "عند تحديث السوق" : "When market updates"}</span> : <bdi className="tabular price-nowrap">{formatMoney(quoteItemsMinor ?? itemsSubtotalMinor, locale)}</bdi>}</div>
              {quoteCalc && quoteCalc.discountTotalMinor > 0 && (
                <div className="checkout-quote-row text-emerald"><span>{isAr ? `خصم (${quoteCalc.appliedCouponCode})` : "Discount"}</span><bdi className="tabular price-nowrap">−{formatMoney(quoteCalc.discountTotalMinor, locale)}</bdi></div>
              )}
              <div className="checkout-quote-row"><span>{isAr ? "التوصيل" : "Delivery"}</span>{deliveryBlocked && !quoteCalc ? <span className="text-sm">{isAr ? "غير متاح للمحافظة دي" : "Unavailable here"}</span> : <bdi className="tabular price-nowrap">{formatMoney(quoteCalc ? quoteCalc.deliveryMinor : estDeliveryMinor, locale)}</bdi>}</div>
              {(quoteCalc ? quoteCalc.giftWrapMinor > 0 : giftWrap) && (
                <div className="checkout-quote-row"><span>{isAr ? "تغليف الهدية" : "Gift wrap"}</span><bdi className="tabular price-nowrap">{formatMoney(quoteCalc ? quoteCalc.giftWrapMinor : estGiftWrapMinor, locale)}</bdi></div>
              )}
              <hr className="divider" />
              <div className="checkout-quote-row checkout-quote-total">
                <span>{quoteCalc ? (isAr ? "المستحق المثبت" : "Locked payable") : isAr ? "الإجمالي الاسترشادي" : "Estimated total"}</span>
                {pricingBlocked && !quoteCalc ? <span className="text-sm">{isAr ? "عند تحديث السوق" : "When market updates"}</span> : <bdi className="tabular price-nowrap text-gold">{formatMoney(quoteCalc ? quoteCalc.payableMinor : estTotalMinor, locale)}</bdi>}
              </div>
              <p className="text-xs text-muted mt-2">
                {quoteCalc
                  ? isAr ? "سعر مثبت من الخادم حتى انتهاء العد التنازلي." : "Server-locked price until the countdown ends."
                  : pricingBlocked
                    ? isAr ? "آخر سعر معروف غير قابل للتثبيت الآن." : "Last known rate is not lockable now."
                    : isAr ? "إجمالي استرشادي قبل تثبيت السعر؛ الخصم إن وجد يظهر في عرض الخادم." : "Estimate before price lock; any discount appears in the server quote."}
                {rateRecordedAt && !quoteCalc ? ` • ${new Date(rateRecordedAt).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })} ${isAr ? "بتوقيت القاهرة" : "Cairo time"}` : ""}
              </p>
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
