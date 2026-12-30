"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck, Search } from "lucide-react";

export default function CertificateVerifyPage() {
  const sp = useSearchParams();
  const [code, setCode] = useState(sp.get("code") || "");
  const [res, setRes] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const verify = async (c: string) => {
    setErr(null);
    setRes(null);
    if (!c.trim()) { setErr("اكتب رمز الشهادة المطبوع على بطاقة القطعة أولًا."); return; }
    try {
      const r = await fetch(`/api/v1/services?certificate=${encodeURIComponent(c.trim())}`);
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) setErr("محاولات كتير في وقت قصير. استنى دقيقة وحاول تاني.");
      else if (!r.ok) setErr(j.messageAr || "رمز الشهادة غير موجود. راجع الرمز حرفيًا من بطاقة القطعة، ولو الشهادة من فرع آخر تواصل مع الفرع.");
      else setRes(j);
    } catch {
      setErr("تعذر الاتصال بالخادم. حاول تاني بعد لحظات.");
    }
  };

  useEffect(() => {
    const initial = sp.get("code");
    if (!initial) return;
    let cancelled = false;
    fetch(`/api/v1/services?certificate=${encodeURIComponent(initial.trim())}`)
      .then(async (r) => ({ ok: r.ok, j: await r.json() }))
      .then(({ ok, j }) => {
        if (cancelled) return;
        if (!ok) setErr(j.messageAr || "رمز الشهادة غير موجود.");
        else setRes(j);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [sp]);

  return (
    <div className="container section-tight" style={{ maxWidth: 680 }}>
      <span className="eyebrow">التحقق من الأصالة والشهادة</span>
      <h1 className="section-title mb-2">التحقق من شهادة قطعة برمزها الفريد</h1>
      <p className="text-sm text-secondary mb-6">
        لا يعرض التحقق بيانات المالك أو مكان التخزين لحماية الخصوصية. أدخل رمز الشهادة المطبوع على بطاقة القطعة أو الفاتورة (بيبدأ غالبًا بـ EG-CERT).
      </p>
      <form onSubmit={(e) => { e.preventDefault(); verify(code); }} className="flex gap-2 mb-6 items-end">
        <div className="field" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="cert-code">رمز الشهادة</label>
          <input id="cert-code" className="input" dir="ltr" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="EG-CERT-…" />
        </div>
        <button type="submit" className="btn btn-dark"><Search size={16} /> تحقق</button>
      </form>
      {err && <div className="callout callout-error" role="alert">{err}</div>}
      {res && (
        <div className="panel">
          <div className="flex items-center gap-2 text-emerald font-bold mb-3">
            <ShieldCheck size={20} /> شهادة موثقة
          </div>
          <div className="flex-col gap-2 text-sm">
            <div className="flex justify-between"><span>رمز الشهادة</span><bdi className="tabular font-bold">{String(res.certificateCode)}</bdi></div>
            <div className="flex justify-between"><span>القطعة</span><span>{String(res.itemNameAr)}</span></div>
            <div className="flex justify-between"><span>العيار</span><bdi>{String(res.karat)}K</bdi></div>
            <div className="flex justify-between"><span>الوزن الإجمالي</span><bdi className="tabular">{String(res.grossGrams)} جم</bdi></div>
            <div className="flex justify-between"><span>وزن الذهب الصافي</span><bdi className="tabular font-bold">{String(res.billableGrams)} جم</bdi></div>
            <div className="flex justify-between"><span>الجهة المصدرة</span><span>{String(res.issuer)}</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
