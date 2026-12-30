"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ShieldCheck, Search } from "lucide-react";
import { isDemoCertificate } from "@/lib/ux-forms";
import { safeProductReturnTo } from "@/lib/ux-integrity";

export default function CertificateVerifyPage() {
  const sp = useSearchParams();
  const pathname = usePathname() ?? "/eg/ar/certificates/verify";
  const parts = pathname.split("/");
  const base = parts.slice(0, 3).join("/") || "/eg/ar";
  const isAr = parts[2] !== "en";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [code, setCode] = useState(sp.get("code") || "");
  const [res, setRes] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(() => Boolean(sp.get("code")));
  const busyRef = useRef(false);

  const verify = async (c: string) => {
    if (busyRef.current) return;
    if (!c.trim()) {
      setErr(t("اكتب رمز الشهادة المطبوع على بطاقة القطعة أولًا.", "Enter the certificate code printed on the piece card first."));
      document.getElementById("cert-code")?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const r = await fetch(`/api/v1/services?certificate=${encodeURIComponent(c.trim())}`);
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) setErr(t("محاولات كتير في وقت قصير. استنى دقيقة وحاول تاني.", "Too many attempts in a short time. Wait a minute and try again."));
      else if (!r.ok) setErr(isAr ? j.messageAr || "رمز الشهادة غير موجود أو غير ساري. راجعه حرفيًا من بطاقة القطعة." : j.messageEn || "Certificate code not found or no longer valid. Check it exactly as printed.");
      else setRes(j);
    } catch {
      setErr(t("الاتصال اتقطع قبل ما نتأكد. الرمز لسه مكتوب هنا، جرّب تاني لما الاتصال يرجع.", "The connection dropped before we could check. The code is still here; retry when it returns."));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    const initial = sp.get("code");
    if (!initial) return;
    let cancelled = false;
    fetch(`/api/v1/services?certificate=${encodeURIComponent(initial.trim())}`)
      .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
      .then(({ ok, j }) => {
        if (cancelled) return;
        if (!ok) setErr(isAr ? j.messageAr || "رمز الشهادة غير موجود أو غير ساري." : j.messageEn || "Certificate code not found or no longer valid.");
        else setRes(j);
      })
      .catch(() => { if (!cancelled) setErr(t("تعذر الاتصال بالخادم. حاول تاني بعد لحظات.", "Could not reach the server. Try again shortly.")); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const returnTo = safeProductReturnTo(sp.get("returnTo"), base);
  const demo = res ? Boolean(res.demo) || isDemoCertificate(String(res.certificateCode ?? ""), String(res.issuer ?? "")) : false;

  return (
    <div className="container section-tight" style={{ maxWidth: 680 }}>
      <span className="eyebrow">{t("التحقق من الأصالة والشهادة", "Authenticity & certificate check")}</span>
      <h1 className="section-title mb-2">{t("التحقق من شهادة قطعة برمزها الفريد", "Verify a piece certificate by its code")}</h1>
      <p className="text-sm text-secondary mb-6">
        {t(
          "لا يعرض التحقق بيانات المالك أو مكان التخزين لحماية الخصوصية. أدخل رمز الشهادة المطبوع على بطاقة القطعة أو الفاتورة (بيبدأ غالبًا بـ EG-CERT).",
          "Verification never shows owner details or storage location. Enter the code printed on the piece card or invoice (usually starts with EG-CERT)."
        )}
      </p>
      {returnTo && (
        <div className="callout callout-success mb-6" role="status">
          <span>{t("جيت من قطعة محددة. ارجع لها بنفس المقاس واللون بعد التحقق.", "You came from a specific piece. Return to it with the same size and color after verifying.")}</span>
          <Link href={returnTo} className="btn btn-dark btn-sm" style={{ minHeight: 44 }}>
            {t("ارجع لنفس القطعة والمقاس", "Back to the same piece and size")}
          </Link>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); verify(code); }} className="flex gap-2 mb-6 items-end flex-wrap premium-form" noValidate aria-busy={busy}>
        <div className="field" style={{ flex: "1 1 240px" }}>
          <label className="field-label" htmlFor="cert-code">{t("رمز الشهادة *", "Certificate code *")}</label>
          <input id="cert-code" className="input tabular" dir="ltr" autoComplete="off" value={code}
            onChange={(e) => setCode(e.target.value)} placeholder="EG-CERT-…"
            aria-invalid={Boolean(err && !res)} aria-describedby={err ? "cert-err" : undefined} />
        </div>
        <button type="submit" className="btn btn-dark" disabled={busy} aria-busy={busy}>
          <Search size={16} aria-hidden="true" /> {busy ? t("جار التحقق…", "Checking…") : t("تحقق", "Verify")}
        </button>
      </form>
      {err && (
        <div id="cert-err" className="callout callout-error" role="alert">
          {err}{" "}
          <Link href={`${base}/contact`} className="btn-link">{t("اسأل الفرع", "Ask the branch")}</Link>
        </div>
      )}
      {res && (
        <div className="panel" role="status">
          <div className="flex items-center gap-2 text-emerald font-bold mb-3 flex-wrap">
            <ShieldCheck size={20} aria-hidden="true" />
            {demo ? t("شهادة تجريبية للعرض", "Demo certificate") : t("شهادة موثقة", "Verified certificate")}
            {demo && <span className="badge badge-amber">{t("بيانات عرض، مش إثبات ملكية", "Demo data, not proof of ownership")}</span>}
          </div>
          <div className="flex-col gap-2 text-sm">
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("رمز الشهادة", "Certificate code")}</span><bdi className="tabular font-bold">{String(res.certificateCode)}</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("القطعة", "Piece")}</span><span>{isAr ? String(res.itemNameAr) : String(res.itemNameEn ?? res.itemNameAr)}</span></div>
            {res.sku ? <div className="flex justify-between gap-3 flex-wrap"><span>SKU</span><bdi className="tabular">{String(res.sku)}</bdi></div> : null}
            {(res.variantLabelAr || res.variantLabelEn) ? (
              <div className="flex justify-between gap-3 flex-wrap">
                <span>{t("المتغير", "Variant")}</span>
                <span>{isAr ? String(res.variantLabelAr ?? "") : String(res.variantLabelEn ?? "")}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("العيار", "Karat")}</span><bdi>{String(res.karat)}K</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("الوزن الإجمالي", "Gross weight")}</span><bdi className="tabular">{String(res.grossGrams)} {t("جم", "g")}</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("وزن الذهب الصافي", "Net gold weight")}</span><bdi className="tabular font-bold">{String(res.billableGrams)} {t("جم", "g")}</bdi></div>
            <div className="flex justify-between gap-3 flex-wrap"><span>{t("الجهة المصدرة", "Issuer")}</span><span>{isAr ? String(res.issuer) : String(res.issuerEn ?? res.issuer)}</span></div>
          </div>
          <p className="text-xs text-muted mt-3">
            {t(
              "طابق الرمز والعيار والوزن مع بطاقة قطعتك وفاتورتك. أي اختلاف، ما تعتمدش على الشاشة دي لوحدها وتواصل مع الفرع.",
              "Match the code, karat, and weight against your piece card and invoice. If anything differs, do not rely on this screen alone; contact the branch."
            )}
          </p>
        </div>
      )}
    </div>
  );
}
