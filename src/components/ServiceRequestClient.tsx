"use client";

import React, { useState } from "react";
import { CheckCircle2 } from "lucide-react";

export function ServiceRequestForm({
  requestType,
  title,
  desc,
  extraFields,
}: {
  requestType: "custom" | "repair" | "exchange" | "sell_gold" | "corporate" | "consultation" | "contact" | "return";
  title: string;
  desc: string;
  extraFields?: Array<{ key: string; label: string; placeholder?: string; type?: string }>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+2010");
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [doneRef, setDoneRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestType, contactName: name, contactPhone: phone, payload: extras }),
      });
      const json = await res.json();
      if (res.ok) setDoneRef(json.requestNumber);
    } finally {
      setBusy(false);
    }
  };

  if (doneRef) {
    return (
      <div className="panel">
        <div className="flex items-center gap-3 text-emerald mb-2 font-bold">
          <CheckCircle2 size={24} /> تم تسجيل طلبك بنجاح
        </div>
        <p className="text-sm">رقم المتابعة: <bdi className="tabular font-bold">{doneRef}</bdi></p>
        <p className="text-xs text-muted">سيتواصل معك فريق فرع السيوف خلال مواعيد العمل الرسمية (تجريبي).</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="panel flex-col gap-4">
      <div>
        <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{title}</h2>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>{desc}</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <div className="field">
          <label className="field-label">الاسم الكامل *</label>
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label">رقم الهاتف / واتساب *</label>
          <input className="input tabular" dir="ltr" required value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>
      {extraFields?.map((f) => (
        <div className="field" key={f.key}>
          <label className="field-label">{f.label}</label>
          <input
            className="input"
            type={f.type ?? "text"}
            placeholder={f.placeholder}
            value={extras[f.key] ?? ""}
            onChange={(e) => setExtras((p) => ({ ...p, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        إرسال الطلب وحفظ رقم متابعة
      </button>
    </form>
  );
}
