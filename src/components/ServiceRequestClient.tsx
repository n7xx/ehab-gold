"use client";

import React, { useState } from "react";
import { CheckCircle2 } from "lucide-react";

/** EG-042/043: labelled service form; shows tracking reference only after a successful save. */
export function ServiceRequestForm({
  requestType,
  title,
  desc,
  extraFields,
}: {
  requestType: "custom" | "repair" | "exchange" | "sell_gold" | "corporate" | "consultation" | "contact" | "return";
  title: string;
  desc: string;
  extraFields?: Array<{ key: string; label: string; placeholder?: string; type?: string; hint?: string; required?: boolean }>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+2010");
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [doneRef, setDoneRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestType, contactName: name, contactPhone: phone, payload: extras }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.requestNumber) setDoneRef(json.requestNumber);
      else if (res.status === 429) setErr("طلبات كتير في وقت قصير. استنى دقيقة وحاول تاني، أو تواصل مع الفرع مباشرة.");
      else setErr(json.messageAr || "تعذر حفظ الطلب. راجع البيانات وحاول تاني، أو تواصل مع الفرع مباشرة.");
    } catch {
      setErr("تعذر الاتصال بالخادم. حاول تاني بعد لحظات.");
    } finally {
      setBusy(false);
    }
  };

  if (doneRef) {
    return (
      <div className="panel" role="status">
        <div className="flex items-center gap-3 text-emerald mb-2 font-bold">
          <CheckCircle2 size={24} /> تم تسجيل طلبك بنجاح
        </div>
        <p className="text-sm">رقم المتابعة: <bdi className="tabular font-bold">{doneRef}</bdi></p>
        <p className="text-xs text-muted">احتفظ بالرقم ده للمتابعة. هيتواصل معك فريق فرع السيوف خلال مواعيد العمل المعلنة، من غير وعد بزمن رد محدد.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="panel flex-col gap-4" aria-label={title}>
      <div>
        <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{title}</h2>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>{desc}</p>
        <p className="text-xs text-muted mt-1">بنطلب البيانات اللازمة للخدمة بس. الحقول اللي عليها * مطلوبة.</p>
      </div>
      {err && <div className="callout callout-error text-sm" role="alert">{err}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <div className="field">
          <label className="field-label" htmlFor={`svc-name-${uid}`}>الاسم الكامل *</label>
          <input id={`svc-name-${uid}`} className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`svc-phone-${uid}`}>رقم الهاتف / واتساب *</label>
          <input id={`svc-phone-${uid}`} className="input tabular" dir="ltr" autoComplete="tel" required value={phone}
            onChange={(e) => setPhone(e.target.value)} aria-describedby={`svc-phone-hint-${uid}`} />
          <span id={`svc-phone-hint-${uid}`} className="text-xs text-muted">الرقم اللي هيتواصل معاك عليه الفرع بخصوص الطلب ده بس.</span>
        </div>
      </div>
      {extraFields?.map((f) => (
        <div className="field" key={f.key}>
          <label className="field-label" htmlFor={`svc-${f.key}-${uid}`}>{f.label}{f.required ? " *" : ""}</label>
          <input
            id={`svc-${f.key}-${uid}`}
            className="input"
            type={f.type ?? "text"}
            placeholder={f.placeholder}
            required={f.required}
            value={extras[f.key] ?? ""}
            onChange={(e) => setExtras((p) => ({ ...p, [f.key]: e.target.value }))}
            aria-describedby={f.hint ? `svc-${f.key}-hint-${uid}` : undefined}
          />
          {f.hint && <span id={`svc-${f.key}-hint-${uid}`} className="text-xs text-muted">{f.hint}</span>}
        </div>
      ))}
      <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
        {busy ? "جار الحفظ..." : "إرسال الطلب وحفظ رقم متابعة"}
      </button>
    </form>
  );
}
