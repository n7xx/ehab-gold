"use client";

import React, { useState } from "react";
import type { Locale } from "@/lib/format";

export function PriceAlertForm({ locale, current21Egp }: { locale: Locale; current21Egp: number }) {
  const isAr = locale === "ar";
  const [karat, setKarat] = useState(21);
  const [threshold, setThreshold] = useState(String(current21Egp - 100));
  const [contact, setContact] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "price",
        karat,
        direction: "below",
        thresholdEgp: Number(threshold),
        contact,
        channel: "whatsapp",
      }),
    });
    if (res.ok) setDone(true);
  };

  if (done) {
    return (
      <div className="callout callout-success text-xs">
        {isAr
          ? "تم تسجيل تنبيه السعر التجريبي. تذكير: التنبيه استرشادي ولا يعتبر عرض بيع ملزمًا."
          : "Demo price alert saved. Alerts are informational, not binding offers."}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex-col gap-2">
      <div className="flex gap-2">
        <select className="select" value={karat} onChange={(e) => setKarat(Number(e.target.value))} style={{ width: 110 }}>
          <option value={21}>21K</option>
          <option value={24}>24K</option>
          <option value={18}>18K</option>
        </select>
        <input className="input tabular" type="number" value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder={isAr ? "العتبة ج.م" : "Target EGP"} />
      </div>
      <div className="flex gap-2">
        <input className="input" required value={contact} onChange={(e) => setContact(e.target.value)} placeholder={isAr ? "واتساب أو بريد" : "WhatsApp or email"} />
        <button type="submit" className="btn btn-dark btn-sm">{isAr ? "تفعيل" : "Set"}</button>
      </div>
    </form>
  );
}
