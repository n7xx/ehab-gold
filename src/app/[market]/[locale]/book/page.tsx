"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock, Download, AlertTriangle } from "lucide-react";
import { formatMoney, getCairoDateString, type Locale, type MarketCode } from "@/lib/format";

const SERVICES = [
  { key: "general_visit", ar: "زيارة عامة للفرع", en: "General Showroom Visit", noteAr: "تضمن وقتًا مع موظف فقط — لا تحجز قطعة ولا تثبت سعرًا.", noteEn: "Reserves staff time only. It does not hold a piece or lock a price.", deposit: 0 },
  { key: "piece_tryon", ar: "تجربة قطعة محددة", en: "Single Piece Try-On", noteAr: "تخصيص وقت وتجهيز القطعة المتاحة في السيوف عند تأكيدها.", noteEn: "Reserves time and prepares the available piece at El-Seyouf once confirmed.", deposit: 0 },
  { key: "bridal_tryon", ar: "جلسة تجربة شبكة (60 دقيقة)", en: "Bridal Suite Try-On (60 min)", noteAr: "جلسة أطول مع مستشار الشبكة لتجربة التشكيلة.", noteEn: "A longer session with a bridal consultant to try the suite.", deposit: 0 },
  { key: "deposit_hold", ar: "حجز قطعة بعربون", en: "Deposit Hold", noteAr: "عربون 2,000 ج.م يُطبق مرة واحدة على الفاتورة في نسخة العرض.", noteEn: "A 2,000 EGP deposit applied once to the invoice in this demo. The piece is not finally held before the deposit is paid and confirmed by the branch.", deposit: 200000 },
  { key: "sizing_service", ar: "قياس / صيانة / استبدال", en: "Sizing / Repair / Exchange", noteAr: "تقييم وفحص فعلي بالميزان قبل تحديد أي تكلفة.", noteEn: "Physical inspection and weighing before any cost is set.", deposit: 0 },
] as const;

export default function BookPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const sp = useSearchParams();

  const requestedService = sp.get("service");
  const [serviceType, setServiceType] = useState<string>(
    SERVICES.some((svc) => svc.key === requestedService) ? requestedService! : requestedService ? "general_visit" : "bridal_tryon"
  );
  const [slotDate, setSlotDate] = useState("");
  useEffect(() => {
    Promise.resolve().then(() => setSlotDate(getCairoDateString(new Date(Date.now() + 86400000))));
  }, []);
  const [slots, setSlots] = useState<Array<{ time: string; remaining: number; capacity?: number; available: boolean; reason?: string }>>([]);
  const [nextAvailableDate, setNextAvailableDate] = useState<string | null>(null);
  const [slotTime, setSlotTime] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("+2010");
  const [attendees, setAttendees] = useState(2);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; bookingNumber: string; slotDate: string; slotTime: string; serviceType: string; depositStatus: string } | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  // EG-009: piece context from PDP/cart links, shown and required for
  // piece-specific services instead of an ambiguous generic booking.
  const contextProductId = sp.get("productId");
  const contextVariantId = sp.get("variantId");
  const [contextPiece, setContextPiece] = useState<{ nameAr: string; nameEn: string; variantLabelAr: string; variantLabelEn: string; slug: string } | null>(null);
  const [contextError, setContextError] = useState(false);

  useEffect(() => {
    if (!contextProductId) return;
    let cancelled = false;
    fetch(`/api/v1/products/${encodeURIComponent(contextProductId)}`, { cache: "no-store" })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (!d?.product) { setContextError(true); return; }
        const v = contextVariantId ? d.variants?.find((x: { id: string }) => x.id === contextVariantId) : undefined;
        if (!v) { setContextError(true); return; }
        setContextPiece({
          nameAr: d.product.nameAr,
          nameEn: d.product.nameEn,
          variantLabelAr: v?.labelAr ?? "",
          variantLabelEn: v?.labelEn ?? "",
          slug: d.product.slug,
        });
      })
      .catch(() => { if (!cancelled) setContextError(true); });
    return () => { cancelled = true; };
  }, [contextProductId, contextVariantId]);

  useEffect(() => {
    params.then((p) => {
      setMCode("eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  useEffect(() => {
    fetch(`/api/v1/branches/seyouf/slots?date=${encodeURIComponent(slotDate)}`)
      .then((r) => r.json())
      .then((d) => {
        setSlots(d.slots ?? []);
        setNextAvailableDate(d.nextAvailableDate ?? null);
        const firstAvail = (d.slots ?? []).find((s: { available: boolean }) => s.available);
        setSlotTime(firstAvail?.time ?? "");
      })
      .catch(() => {});
  }, [slotDate]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;
  const selectedSvc = SERVICES.find((s) => s.key === serviceType) ?? SERVICES[0];
  const needsPiece = serviceType === "piece_tryon" || serviceType === "deposit_hold";
  const pieceMissing = needsPiece && (!contextProductId || !contextVariantId || contextError);
  const selectedSlot = slots.find((slot) => slot.time === slotTime);
  const durationMin = serviceType === "bridal_tryon" ? 60 : 30;
  const fieldErrors = {
    name: contactName.trim().length < 2 ? (isAr ? "اكتب الاسم الكامل" : "Enter your full name") : "",
    phone: contactPhone.replace(/[^\d+]/g, "").length < 10 ? (isAr ? "اكتب رقم هاتف صحيح بكود الدولة" : "Enter a valid phone with country code") : "",
    slot: !slotTime ? (isAr ? "اختر وقتًا متاحًا" : "Choose an available time") : "",
    attendees: !Number.isInteger(attendees) || attendees < 1 || attendees > 8
      ? (isAr ? "عدد الحضور لازم يكون من 1 إلى 8" : "Attendees must be between 1 and 8")
      : selectedSlot && attendees > selectedSlot.remaining
        ? (isAr ? `الموعد ده فاضل فيه ${selectedSlot.remaining} مكان فقط` : `Only ${selectedSlot.remaining} places remain at this time`)
        : "",
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setTouched({ name: true, phone: true, slot: true, attendees: true });
    if (pieceMissing) {
      setErr(serviceType === "deposit_hold"
        ? (isAr ? "حجز قطعة بعربون محتاج تحديد القطعة والمقاس واللون الأول من صفحة المنتج، أو غيّر الخدمة إلى زيارة عامة." : "A deposit hold requires the exact piece, size and color from its product page first, or switch to a general visit.")
        : (isAr ? "تجربة قطعة محددة محتاجة تحديد القطعة والمقاس واللون الأول من صفحة المنتج، أو غيّر الخدمة إلى زيارة عامة." : "A piece try-on requires the exact piece, size and color from its product page first, or switch to a general visit."));
      return;
    }
    if (Object.values(fieldErrors).some(Boolean)) {
      setErr(isAr ? "راجع الحقول المعلّمة قبل تأكيد الحجز." : "Please fix the highlighted fields before confirming.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const productId = sp.get("productId");
      const variantId = sp.get("variantId");
      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: "seyouf",
          serviceType,
          slotDate,
          slotTime,
          contactName,
          contactPhone,
          attendees,
          notes,
          items: productId ? [{ productId, variantId: variantId || undefined }] : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(isAr ? json.messageAr || "تعذر إتمام الحجز" : json.messageEn || "Booking failed");
        return;
      }
      setCreated({
        id: json.id,
        bookingNumber: json.bookingNumber,
        slotDate,
        slotTime,
        serviceType,
        depositStatus: json.depositStatus,
      });
    } finally {
      setBusy(false);
    }
  };

  const downloadIcs = () => {
    if (!created) return;
    const dt = created.slotDate.replace(/-/g, "");
    const hr = created.slotTime.replace(":", "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//EHAB GOLD//Showroom Booking//AR",
      "BEGIN:VEVENT",
      `UID:${created.bookingNumber}@ehabgold.demo`,
      `DTSTART:${dt}T${hr}00`,
      `SUMMARY:EHAB GOLD - ${created.bookingNumber}`,
      "LOCATION:El-Seyouf Showroom, Alexandria, Egypt",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${created.bookingNumber}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (created) {
    return (
      <div className="container section-tight book-page book-page--done">
        <div className="panel book-done">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 size={34} color="#17634C" />
            <div>
              <h1 className="book-done-title">
                {created.depositStatus === "unpaid" ? (isAr ? "طلب حجز بانتظار العربون" : "Booking Request Awaiting Deposit") : (isAr ? "تم تأكيد موعدك في فرع السيوف" : "Your El-Seyouf Visit is Confirmed")}
              </h1>
              <div className="text-sm text-muted">
                {isAr ? "رقم الحجز:" : "Ref:"} <bdi className="tabular font-bold">{created.bookingNumber}</bdi>
              </div>
            </div>
          </div>

          <div className="panel-ivory book-summary">
            <div className="book-summary-row"><span>{isAr ? "نوع الخدمة" : "Service"}</span><strong>{isAr ? selectedSvc.ar : selectedSvc.en}</strong></div>
            <div className="book-summary-row"><span>{isAr ? "التاريخ والوقت (القاهرة)" : "Date & Time (Cairo)"}</span><bdi className="tabular font-bold">{created.slotDate} • {created.slotTime}</bdi></div>
            {contextPiece && needsPiece && (
              <div className="book-summary-row"><span>{isAr ? "القطعة" : "Piece"}</span><strong>{isAr ? contextPiece.nameAr : contextPiece.nameEn} • {isAr ? contextPiece.variantLabelAr : contextPiece.variantLabelEn}</strong></div>
            )}
            <div className="book-summary-row"><span>{isAr ? "مدة الموعد" : "Duration"}</span><strong>{durationMin} {isAr ? "دقيقة" : "minutes"}</strong></div>
            <div className="book-summary-row"><span>{isAr ? "حالة العربون" : "Deposit Status"}</span><span className={`badge ${created.depositStatus === "unpaid" ? "badge-amber" : "badge-emerald"}`}>{created.depositStatus === "unpaid" ? (isAr ? "غير مدفوع بعد" : "Unpaid") : created.depositStatus === "not_required" ? (isAr ? "لا عربون مطلوب" : "Not required") : created.depositStatus}</span></div>
          </div>

          <div className="callout callout-warning text-xs mb-4">
            {isAr ? selectedSvc.noteAr : selectedSvc.noteEn}
            {created.depositStatus === "unpaid" && (
              <span>{isAr ? " القطعة غير محجوزة نهائيًا قبل دفع العربون وتأكيده من الفرع." : " The piece is not finally held before the deposit is paid and confirmed by the branch."}</span>
            )}
          </div>

          <div className="book-actions">
            <button type="button" className="btn btn-dark" onClick={downloadIcs}>
              <Download size={16} />
              {isAr ? "أضف للتقويم (.ics)" : "Add to Calendar (.ics)"}
            </button>
            <Link href={`${base}/account`} className="btn btn-outline">{isAr ? "إدارة حجوزاتي" : "My Bookings"}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container section-tight book-page">
      <span className="eyebrow">{isAr ? "مركز الحجوزات • فرع السيوف" : "Appointment Center • El-Seyouf"}</span>
      <h1 className="section-title mb-2">{isAr ? "احجز زيارتك بوضوح تام" : "Book Your Showroom Visit"}</h1>
      <p className="text-sm text-secondary book-intro">
        {isAr
          ? "اختر نوع الخدمة لتعرف بالضبط ما الذي يضمنه الموعد قبل إدخال بياناتك."
          : "Pick a service type to see exactly what your reservation guarantees."}
      </p>

      {err && <div className="callout callout-error mb-4"><AlertTriangle size={18} />{err}</div>}

      <form onSubmit={submit} className="panel book-form">
        {/* Service Type Selection */}
        <div className="field">
          <span className="field-label book-step-label">{isAr ? "1. نوع الخدمة المطلوبة" : "1. Service Type"}</span>
          <div className="book-services">
            {SERVICES.map((svc) => (
              <button
                key={svc.key}
                type="button"
                aria-pressed={serviceType === svc.key}
                className={`book-service ${serviceType === svc.key ? "is-selected" : ""}`}
                onClick={() => setServiceType(svc.key)}
              >
                <span className="book-service-title">{isAr ? svc.ar : svc.en}</span>
                <span className="book-service-note">{isAr ? svc.noteAr : svc.noteEn}</span>
                {svc.deposit > 0 && (
                  <span className="badge badge-gold book-service-deposit tabular price-nowrap">{formatMoney(svc.deposit, locale)}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Date & Slot Grid */}
        <div className="book-slot-grid">
          <div className="field">
            <label className="field-label book-step-label" htmlFor="book-date">
              <Calendar size={14} style={{ display: "inline", marginInlineEnd: 6 }} />
              {isAr ? "2. اختر اليوم" : "2. Pick Date"}
            </label>
            <input id="book-date" type="date" className="input" value={slotDate} min={getCairoDateString()} onChange={(e) => setSlotDate(e.target.value)} />
            <span className="field-hint">{isAr ? "كل المواعيد بتوقيت القاهرة" : "All times are Cairo time"}</span>
          </div>

          <div className="field">
            <span className="field-label book-step-label">
              <Clock size={14} style={{ display: "inline", marginInlineEnd: 6 }} />
              {isAr ? "3. اختر الوقت المتاح" : "3. Select Time Slot"}
            </span>
            <div className="book-slots">
              {slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  disabled={!s.available}
                  aria-pressed={slotTime === s.time}
                  className={`book-slot tabular ${slotTime === s.time ? "is-selected" : ""}`}
                  onClick={() => setSlotTime(s.time)}
                >
                  <span className="book-slot-time">{s.time}</span>
                  <span className="book-slot-left">{s.reason === "past" ? (isAr ? "عدى" : "Passed") : isAr ? `${s.remaining} من ${s.capacity ?? s.remaining} مكان` : `${s.remaining} of ${s.capacity ?? s.remaining} places`}</span>
                </button>
              ))}
            </div>
            {slots.length > 0 && !slots.some((slot) => slot.available) && (
              <div className="callout callout-warning mt-2" role="status">
                <span>{isAr ? "مفيش مواعيد مناسبة متبقية في اليوم ده." : "No suitable appointments remain on this day."}</span>
                {nextAvailableDate && (
                  <button type="button" className="btn-link" onClick={() => setSlotDate(nextAvailableDate)}>
                    {isAr ? `أول يوم متاح: ${nextAvailableDate}` : `Next available day: ${nextAvailableDate}`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="book-fields">
          <div className="field">
            <label className="field-label" htmlFor="book-name">{isAr ? "الاسم الكامل *" : "Full Name *"}</label>
            <input id="book-name" className="input" autoComplete="name" value={contactName} aria-invalid={touched.name && !!fieldErrors.name} aria-describedby="book-name-err" onBlur={() => setTouched((t) => ({ ...t, name: true }))} onChange={(e) => setContactName(e.target.value)} />
            {touched.name && fieldErrors.name && <p id="book-name-err" className="field-error" role="alert">{fieldErrors.name}</p>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="book-phone">{isAr ? "رقم الهاتف *" : "Phone *"}</label>
            <input id="book-phone" className="input tabular" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" value={contactPhone} aria-invalid={touched.phone && !!fieldErrors.phone} aria-describedby="book-phone-err" onBlur={() => setTouched((t) => ({ ...t, phone: true }))} onChange={(e) => setContactPhone(e.target.value)} />
            {touched.phone && fieldErrors.phone && <p id="book-phone-err" className="field-error" role="alert">{fieldErrors.phone}</p>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="book-attendees">{isAr ? "عدد الحضور" : "Attendees"}</label>
            <input id="book-attendees" className="input tabular" type="number" inputMode="numeric" min={1} max={8} value={attendees} aria-invalid={Boolean(touched.attendees && fieldErrors.attendees)} aria-describedby="book-attendees-err" onBlur={() => setTouched((t) => ({ ...t, attendees: true }))} onChange={(e) => setAttendees(Number(e.target.value))} />
            <span className="field-hint">{isAr ? "من 1 إلى 8، وبحد أقصى الأماكن المتبقية في الموعد" : "1–8, up to the places remaining at the selected time"}</span>
            {touched.attendees && fieldErrors.attendees && <p id="book-attendees-err" className="field-error" role="alert">{fieldErrors.attendees}</p>}
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="book-notes">{isAr ? "ملاحظات اختيارية (المقاسات إن عُرفت، تفضيل لغة)" : "Optional notes"}</label>
          <textarea id="book-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {needsPiece && (
          <div className={`callout ${pieceMissing || contextError ? "callout-warning" : ""}`} role="status">
            {contextPiece ? (
              <span>
                {isAr ? "القطعة المطلوب تجهيزها: " : "Piece to prepare: "}
                <strong>{isAr ? contextPiece.nameAr : contextPiece.nameEn}</strong>
                {(isAr ? contextPiece.variantLabelAr : contextPiece.variantLabelEn) ? ` • ${isAr ? contextPiece.variantLabelAr : contextPiece.variantLabelEn}` : ""}
              </span>
            ) : pieceMissing ? (
              <span>
                {contextError
                  ? (isAr ? "المقاس واللون اللي في الرابط مش متاحين أو مش بيخصوا القطعة دي، ومستبدلناهمش بصمت. اختر القطعة والمقاس من صفحتها أو غيّر الخدمة إلى زيارة عامة." : "The size and color in this link are unavailable or do not belong to this piece and were not silently substituted. Choose the piece and size on its page, or switch to a general visit.")
                  : serviceType === "deposit_hold"
                    ? (isAr ? "حجز قطعة بعربون محتاج تحديد القطعة والمقاس واللون الأول. اخترها من الكتالوج ثم احجز من صفحتها، أو غيّر الخدمة إلى زيارة عامة." : "A deposit hold requires the exact piece, size and color first. Pick it in the catalog and book from its page, or switch to a general visit.")
                    : (isAr ? "تجربة قطعة محددة تحتاج اختيار القطعة والمقاس واللون أولًا. اخترها من الكتالوج ثم اضغط «احجز تجربة» من صفحتها، أو غيّر الخدمة إلى زيارة عامة." : "A specific piece try-on needs the exact piece, size and color chosen first. Pick it in the catalog and use “Book try-on” on its page, or switch to a general visit.")}{" "}
                <Link href={`${base}/shop`} className="btn-link">{isAr ? "تصفح القطع" : "Browse pieces"}</Link>
              </span>
            ) : (
              <span>{isAr ? "جار تحميل بيانات القطعة المختارة..." : "Loading the selected piece..."}</span>
            )}
          </div>
        )}

        <div className="panel-ivory book-summary" aria-live="polite">
          <div className="book-summary-row"><span>{isAr ? "الخدمة" : "Service"}</span><strong>{isAr ? selectedSvc.ar : selectedSvc.en}</strong></div>
          <div className="book-summary-row"><span>{isAr ? "الفرع" : "Branch"}</span><strong>{isAr ? "فرع السيوف، الإسكندرية" : "El-Seyouf, Alexandria"}</strong></div>
          <div className="book-summary-row"><span>{isAr ? "التاريخ والوقت (القاهرة)" : "Date & time (Cairo)"}</span><bdi className="tabular font-bold">{slotDate || "—"} • {slotTime || (isAr ? "اختر وقتًا" : "pick a time")}</bdi></div>
          {needsPiece && (
            <div className="book-summary-row"><span>{isAr ? "القطعة" : "Piece"}</span><strong>{contextPiece ? `${isAr ? contextPiece.nameAr : contextPiece.nameEn} • ${isAr ? contextPiece.variantLabelAr : contextPiece.variantLabelEn}` : isAr ? "لم تُختر بعد" : "Not chosen yet"}</strong></div>
          )}
          <div className="book-summary-row"><span>{isAr ? "مدة الموعد" : "Duration"}</span><strong>{durationMin} {isAr ? "دقيقة" : "minutes"}</strong></div>
          <div className="book-summary-row"><span>{isAr ? "العربون" : "Deposit"}</span><strong>{selectedSvc.deposit > 0 ? formatMoney(selectedSvc.deposit, locale) : isAr ? "لا عربون مطلوب" : "Not required"}</strong></div>
        </div>

        <button type="submit" className="btn btn-primary btn-lg book-submit" disabled={busy || pieceMissing} aria-describedby={pieceMissing ? "book-piece-required" : undefined}>
          {isAr ? "تأكيد الحجز في فرع السيوف" : "Confirm El-Seyouf Booking"}
        </button>
        {pieceMissing && (
          <p id="book-piece-required" className="field-error" role="alert">
            {isAr ? "زر التأكيد متوقف حتى تختار القطعة أو تغيّر نوع الخدمة." : "Confirmation is paused until you choose a piece or change the service type."}
          </p>
        )}
      </form>
    </div>
  );
}
