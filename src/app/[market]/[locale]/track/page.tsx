"use client";

import React, { useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { formatMoney } from "@/lib/format";

export default function TrackPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<{ order: Record<string, unknown> } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setResult(null);
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(orderNumber.trim())}?phone=${encodeURIComponent(phone.trim())}`);
      const json = await res.json().catch(() => ({}));
      if (res.status === 429) setErr("محاولات كتير في وقت قصير. استنى دقيقة وحاول تاني.");
      else if (res.status === 404) setErr("مش لاقيين طلب بالرقم والهاتف دول. راجع الرقم من رسالة التأكيد أو الفاتورة، وتأكد إن الهاتف هو المسجل مع الطلب.");
      else if (!res.ok) setErr(json.messageAr || "تعذر التحقق من الطلب. تأكد من رقم الطلب ورقم الهاتف المسجل.");
      else setResult(json);
    } catch {
      setErr("تعذر الاتصال بالخادم. حاول تاني بعد لحظات.");
    }
  };

  return (
    <div className="container section-tight" style={{ maxWidth: 680 }}>
      <span className="eyebrow">تتبع الطلب الآمن</span>
      <h1 className="section-title mb-2">تتبع طلبك برقم الطلب والهاتف</h1>
      <p className="text-sm text-secondary mb-6">
        لحماية خصوصيتك، لا يكفي رقم الطلب وحده لعرض التفاصيل. رقم الطلب موجود في رسالة التأكيد والفاتورة (بيبدأ بـ EG-)، وأدخل معاه رقم الهاتف المسجل مع الطلب.
      </p>

      <form onSubmit={search} className="panel flex-col gap-3 mb-6">
        <div className="field">
          <label className="field-label" htmlFor="track-order">رقم الطلب</label>
          <input id="track-order" className="input" required dir="ltr" autoComplete="off" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="EG-2026-12345" />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="track-phone">رقم الهاتف المسجل مع الطلب</label>
          <input id="track-phone" className="input" required dir="ltr" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2010..." />
        </div>
        <button type="submit" className="btn btn-dark"><Search size={16} /> تحقق وعرض الحالة</button>
      </form>

      {err && <div className="callout callout-error" role="alert">{err} <span className="text-xs">لو لسه مش شغال، تواصل مع فرع السيوف من صفحة التواصل.</span></div>}
      {result && (
        <div className="panel">
          <div className="flex items-center gap-2 text-emerald mb-3 font-bold">
            <ShieldCheck size={18} /> تم التحقق من ملكية الطلب
          </div>
          <div className="flex-col gap-2 text-sm">
            <div className="flex justify-between"><span>رقم الطلب</span><bdi className="tabular font-bold">{String(result.order.order_number)}</bdi></div>
            <div className="flex justify-between"><span>حالة الطلب</span><span className="badge badge-gold">{{ awaiting_payment: "بانتظار الدفع", confirmed: "مؤكد", preparing: "قيد التجهيز", ready: "جاهز للاستلام", shipped: "تم الشحن", delivered: "تم التسليم", collected: "تم الاستلام", cancelled: "ملغي", on_hold: "موقوف مؤقتًا" }[String(result.order.status)] ?? String(result.order.status)}</span></div>
            <div className="flex justify-between"><span>حالة الدفع</span><span className="badge badge-emerald">{{ created: "لم يبدأ", pending: "قيد المعالجة", authorized: "مصرح", captured: "مدفوع", partly_refunded: "مسترد جزئيًا", refunded: "مسترد", failed: "فشل الدفع" }[String(result.order.payment_status)] ?? String(result.order.payment_status)}</span></div>
            <div className="flex justify-between"><span>الإجمالي الثابت</span><bdi className="tabular font-bold">{formatMoney(Number(result.order.total_minor), "ar")}</bdi></div>
          </div>
        </div>
      )}
    </div>
  );
}
