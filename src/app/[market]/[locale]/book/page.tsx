"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Calendar, CheckCircle2, Clock, Download, AlertTriangle } from "lucide-react";
import { formatMoney, getCairoDateString, type Locale, type MarketCode } from "@/lib/format";

const SERVICES = [
  { key: "general_visit", ar: "زيارة عامة للفرع", en: "General Showroom Visit", noteAr: "تضمن وقتًا مع موظف فقط — لا تحجز قطعة ولا تثبت سعرًا.", deposit: 0 },
  { key: "piece_tryon", ar: "تجربة قطعة محددة", en: "Single Piece Try-On", noteAr: "تخصيص وقت وتجهيز القطعة المتاحة في السيوف عند تأكيدها.", deposit: 0 },
  { key: "bridal_tryon", ar: "جلسة تجربة شبكة (60 دقيقة)", en: "Bridal Suite Try-On (60 min)", noteAr: "جلسة أطول مع مستشار الشبكة لتجربة التشكيلة.", deposit: 0 },
  { key: "deposit_hold", ar: "حجز قطعة بعربون تجريبي", en: "Deposit Hold (Demo)", noteAr: "عربون تجريبي 2,000 ج.م يُطبق مرة واحدة على الفاتورة.", deposit: 200000 },
  { key: "sizing_service", ar: "قياس / صيانة / استبدال", en: "Sizing / Repair / Exchange", noteAr: "تقييم وفحص فعلي بالميزان قبل تحديد أي تكلفة.", deposit: 0 },
] as const;

export default function BookPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const sp = useSearchParams();

  const [serviceType, setServiceType] = useState<string>(sp.get("service") || "bridal_tryon");
  const [slotDate, setSlotDate] = useState("");
  useEffect(() => {
    Promise.resolve().then(() => setSlotDate(getCairoDateString(new Date(Date.now() + 86400000))));
  }, []);
  const [slots, setSlots] = useState<Array<{ time: string; remaining: number; available: boolean }>>([]);
  const [slotTime, setSlotTime] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("+2010");
  const [attendees, setAttendees] = useState(2);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; bookingNumber: string; slotDate: string; slotTime: string; serviceType: string; depositStatus: string } | null>(null);

  useEffect(() => {
    params.then((p) => {
      setMCode(p.market === "sa" ? "sa" : "eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  useEffect(() => {
    fetch(`/api/v1/branches/seyouf/slots?date=${encodeURIComponent(slotDate)}`)
      .then((r) => r.json())
      .then((d) => {
        setSlots(d.slots ?? []);
        const firstAvail = (d.slots ?? []).find((s: { available: boolean }) => s.available);
        setSlotTime(firstAvail?.time ?? "");
      })
      .catch(() => {});
  }, [slotDate]);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;
  const selectedSvc = SERVICES.find((s) => s.key === serviceType) ?? SERVICES[0];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      <div className="container section-tight" style={{ maxWidth: 680 }}>
        <div className="panel">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 size={34} color="#17634C" />
            <div>
              <h1 style={{ fontSize: "1.5rem", margin: 0 }}>
                {created.depositStatus === "unpaid" ? (isAr ? "طلب حجز بانتظار العربون" : "Booking Request Awaiting Deposit") : (isAr ? "تم تأكيد موعدك في فرع السيوف" : "Your El-Seyouf Visit is Confirmed")}
              </h1>
              <div className="text-sm text-muted">
                {isAr ? "رقم الحجز:" : "Ref:"} <bdi className="tabular font-bold">{created.bookingNumber}</bdi>
              </div>
            </div>
          </div>

          <div className="panel-ivory text-sm flex-col gap-2 mb-4">
            <div className="flex justify-between"><span>{isAr ? "نوع الخدمة" : "Service"}</span><strong>{isAr ? selectedSvc.ar : selectedSvc.en}</strong></div>
            <div className="flex justify-between"><span>{isAr ? "التاريخ والوقت (القاهرة)" : "Date & Time (Cairo)"}</span><bdi className="tabular font-bold">{created.slotDate} • {created.slotTime}</bdi></div>
            <div className="flex justify-between"><span>{isAr ? "حالة العربون" : "Deposit Status"}</span><span className={`badge ${created.depositStatus === "unpaid" ? "badge-amber" : "badge-emerald"}`}>{created.depositStatus === "unpaid" ? (isAr ? "غير مدفوع بعد" : "Unpaid") : created.depositStatus === "not_required" ? (isAr ? "لا عربون مطلوب" : "Not required") : created.depositStatus}</span></div>
          </div>

          <div className="callout callout-warning text-xs mb-4">
            {selectedSvc.noteAr}
            {created.depositStatus === "unpaid" && (
              <span>{isAr ? " القطعة غير محجوزة نهائيًا قبل دفع العربون وتأكيده من الفرع." : " The piece is not finally held before the deposit is paid and confirmed by the branch."}</span>
            )}
          </div>

          <div className="flex gap-3 flex-wrap">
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
    <div className="container section-tight" style={{ maxWidth: 880 }}>
      <span className="eyebrow">{isAr ? "مركز الحجوزات • فرع السيوف" : "Appointment Center • El-Seyouf"}</span>
      <h1 className="section-title mb-2">{isAr ? "احجز زيارتك بوضوح تام" : "Book Your Showroom Visit"}</h1>
      <p className="text-sm text-secondary mb-6">
        {isAr
          ? "اختر نوع الخدمة لتعرف بالضبط ما الذي يضمنه الموعد قبل إدخال بياناتك."
          : "Pick a service type to see exactly what your reservation guarantees."}
      </p>

      {err && <div className="callout callout-error mb-4"><AlertTriangle size={18} />{err}</div>}

      <form onSubmit={submit} className="panel flex-col gap-5">
        {/* Service Type Selection */}
        <div className="field">
          <label className="field-label">{isAr ? "1. نوع الخدمة المطلوبة" : "1. Service Type"}</label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            {SERVICES.map((svc) => (
              <button
                key={svc.key}
                type="button"
                className="panel"
                style={{
                  textAlign: "start",
                  padding: 14,
                  cursor: "pointer",
                  borderColor: serviceType === svc.key ? "var(--gold-dark)" : "var(--border)",
                  background: serviceType === svc.key ? "var(--ivory-deep)" : "var(--white)",
                }}
                onClick={() => setServiceType(svc.key)}
              >
                <div className="font-bold text-sm">{isAr ? svc.ar : svc.en}</div>
                <div className="text-xs text-muted mt-1">{svc.noteAr}</div>
                {svc.deposit > 0 && (
                  <span className="badge badge-gold mt-2 tabular">{formatMoney(svc.deposit, locale)}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Date & Slot Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 20 }} className="book-slot-grid">
          <div className="field">
            <label className="field-label" htmlFor="book-date">
              <Calendar size={14} style={{ display: "inline", marginInlineEnd: 6 }} />
              {isAr ? "2. اختر اليوم" : "2. Pick Date"}
            </label>
            <input id="book-date" type="date" className="input" value={slotDate} min={getCairoDateString()} onChange={(e) => setSlotDate(e.target.value)} />
            <span className="field-hint">{isAr ? "توقيت فرع السيوف (Africa/Cairo)" : "Africa/Cairo Timezone"}</span>
          </div>

          <div className="field">
            <label className="field-label">
              <Clock size={14} style={{ display: "inline", marginInlineEnd: 6 }} />
              {isAr ? "3. اختر الوقت المتاح" : "3. Select Time Slot"}
            </label>
            <div className="flex gap-2 flex-wrap">
              {slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  disabled={!s.available}
                  className={`btn btn-sm tabular ${slotTime === s.time ? "btn-dark" : "btn-outline"}`}
                  onClick={() => setSlotTime(s.time)}
                >
                  {s.time} ({isAr ? `${s.remaining} متاح` : `${s.remaining} left`})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Details */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          <div className="field">
            <label className="field-label">{isAr ? "الاسم الكامل *" : "Full Name *"}</label>
            <input className="input" required value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">{isAr ? "رقم الهاتف *" : "Phone *"}</label>
            <input className="input tabular" dir="ltr" required value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">{isAr ? "عدد الحضور" : "Attendees"}</label>
            <input className="input tabular" type="number" min={1} max={8} value={attendees} onChange={(e) => setAttendees(Number(e.target.value) || 1)} />
          </div>
        </div>

        <div className="field">
          <label className="field-label">{isAr ? "ملاحظات اختيارية (المقاسات إن عُرفت، تفضيل لغة)" : "Optional notes"}</label>
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !slotTime}>
          {isAr ? "تأكيد الحجز في فرع السيوف" : "Confirm El-Seyouf Booking"}
        </button>
      </form>
      <style>{`@media (max-width: 700px) { .book-slot-grid { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  );
}
