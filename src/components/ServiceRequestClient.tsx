"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, WifiOff } from "lucide-react";
import { isKaratOption, normalizePhone, parseBudgetMinor, parseWeightGrams } from "@/lib/ux-forms";

export interface ServiceField {
  key: string;
  label: string;
  labelEn?: string;
  placeholder?: string;
  placeholderEn?: string;
  /** text | textarea | select | karat | budget | weight */
  kind?: "text" | "textarea" | "select" | "karat" | "budget" | "weight";
  options?: Array<{ value: string; label: string; labelEn?: string }>;
  hint?: string;
  hintEn?: string;
  required?: boolean;
  maxLength?: number;
  minLength?: number;
}

interface CarrySummary {
  summaryAr: string;
  summaryEn: string;
  partial: boolean;
  savedAt: string;
}

/**
 * UX-054/055/060/065/068/069/076/088: one honest service form.
 * tel input + normalization, select karats, positive budget/weight,
 * textareas with counters, inline errors + summary + focus-first-error,
 * offline guard, double-submit guard, draft kept in sessionStorage
 * (non-contact fields only), success only after a saved reference,
 * and copy that never claims a confirmed appointment or a balance.
 */
export function ServiceRequestForm({
  requestType,
  title,
  titleEn,
  desc,
  descEn,
  extraFields,
  locale = "ar",
  carryKey,
}: {
  requestType: "custom" | "repair" | "exchange" | "sell_gold" | "corporate" | "consultation" | "contact" | "return";
  title: string;
  titleEn?: string;
  desc: string;
  descEn?: string;
  extraFields?: ServiceField[];
  locale?: "ar" | "en";
  /** sessionStorage key written by the old-gold calculator (UX-053 carry). */
  carryKey?: string;
}) {
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [doneRef, setDoneRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const online = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("online", onChange);
      window.addEventListener("offline", onChange);
      return () => {
        window.removeEventListener("online", onChange);
        window.removeEventListener("offline", onChange);
      };
    },
    () => navigator.onLine,
    () => true
  );
  const [carry, setCarry] = useState<CarrySummary | null>(null);
  const [carryConfirmed, setCarryConfirmed] = useState(false);
  const submittingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const draftKey = `eg-service-draft-${requestType}`;

  // Restoring a device-local draft/carry is syncing from an external store.
  /* eslint-disable react-hooks/set-state-in-effect -- device-local draft restore */
  useEffect(() => {
    try {
      const draft = sessionStorage.getItem(draftKey);
      if (draft) setExtras((p) => ({ ...JSON.parse(draft), ...p }));
      if (carryKey) {
        const raw = sessionStorage.getItem(carryKey);
        if (raw) {
          const parsed = JSON.parse(raw) as CarrySummary;
          setCarry(parsed);
          setExtras((p) =>
            p.estimate_summary ? p : { ...p, estimate_summary: isAr ? parsed.summaryAr : parsed.summaryEn }
          );
        }
      }
    } catch { /* private mode: form still works without a draft */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carryKey, draftKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const setExtra = (key: string, value: string) => {
    setExtras((prev) => {
      const next = { ...prev, [key]: value };
      try { sessionStorage.setItem(draftKey, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));
  };

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = t("اكتب الاسم الكامل (حرفين على الأقل).", "Enter your full name (at least 2 characters).");
    if (!normalizePhone(phone))
      e.phone = t("اكتب رقم هاتف صحيح، مثال 01012345678 أو +201012345678.", "Enter a valid phone, e.g. 01012345678 or +201012345678.");
    for (const f of extraFields ?? []) {
      const v = (extras[f.key] ?? "").trim();
      const label = isAr ? f.label : f.labelEn ?? f.label;
      if (f.required && !v) { e[f.key] = t(`«${label}» مطلوب.`, `“${label}” is required.`); continue; }
      if (!v) continue;
      if (f.kind === "karat" && v !== "unknown" && !isKaratOption(v))
        e[f.key] = t("اختار عيارًا من القائمة أو «مش متأكد».", "Choose a karat from the list or “Not sure”.");
      if (f.kind === "budget" && parseBudgetMinor(v) === null)
        e[f.key] = t("اكتب ميزانية صحيحة أكبر من صفر بالجنيه، أو سيبها فاضية لو لسه مش محدد.", "Enter a valid positive budget in EGP, or leave it empty if undecided.");
      if (f.kind === "weight" && parseWeightGrams(v) === null)
        e[f.key] = t("اكتب وزنًا صحيحًا أكبر من صفر بالجرام (٢٫٥ أو 2.5).", "Enter a valid weight above zero in grams (2.5).");
      if (f.minLength && v.length < f.minLength)
        e[f.key] = t(`اكتب تفاصيل أكتر شوية (${f.minLength} حرف على الأقل) عشان نقدر نساعدك.`, `Add a little more detail (at least ${f.minLength} characters).`);
      if (f.maxLength && v.length > f.maxLength)
        e[f.key] = t(`النص أطول من ${f.maxLength} حرف. اختصره أو كلمنا في الفرع.`, `Text is longer than ${f.maxLength} characters. Shorten it or contact the branch.`);
    }
    if (carry && !carryConfirmed)
      e.carry = t("راجع ملخص الحساب وأكد إنه تقديري قبل الإرسال.", "Review the estimate summary and confirm it is indicative before sending.");
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (submittingRef.current) return;
    const fieldErrors = validate();
    setErrors(fieldErrors);
    const firstKey = Object.keys(fieldErrors).find((k) => fieldErrors[k]);
    if (firstKey) {
      setErr(t("فيه بيانات محتاجة تصحيح قبل الإرسال. راجع الحقول المعلّمة.", "Some details need fixing before sending. Check the marked fields."));
      const target = formRef.current?.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
      target?.focus();
      return;
    }
    if (!online) {
      setErr(t("أنت غير متصل دلوقتي، فالطلب ما اتبعتش. بياناتك محفوظة هنا، جرّب تاني لما الاتصال يرجع.", "You are offline, so nothing was sent. Your entries are kept here; retry when the connection returns."));
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setErr(null);
    try {
      const payload: Record<string, string> = { ...extras };
      for (const f of extraFields ?? []) {
        const v = (extras[f.key] ?? "").trim();
        if (f.kind === "budget" && v) payload[`${f.key}_minor`] = String(parseBudgetMinor(v));
        if (f.kind === "weight" && v) payload[`${f.key}_grams`] = String(parseWeightGrams(v));
      }
      if (carry) payload.estimate_is_indicative = "true";
      const res = await fetch("/api/v1/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType,
          contactName: name.trim(),
          contactPhone: normalizePhone(phone),
          payload,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.requestNumber) {
        setDoneRef(json.requestNumber);
        try { sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
      } else if (res.status === 429) {
        setErr(t("طلبات كتير في وقت قصير. استنى دقيقة وحاول تاني، أو تواصل مع الفرع مباشرة. بياناتك لسه مكتوبة هنا.", "Too many requests in a short time. Wait a minute and retry, or contact the branch. Your entries are still here."));
      } else {
        setErr(isAr ? json.messageAr || "تعذر حفظ الطلب. راجع البيانات وحاول تاني، أو تواصل مع الفرع مباشرة." : json.messageEn || "We could not save the request. Check the details and retry, or contact the branch.");
      }
    } catch {
      setErr(t("الاتصال اتقطع قبل ما نتأكد من الحفظ، فمفيش رقم متابعة لسه. بياناتك محفوظة هنا؛ تحقق من الاتصال وجرّب تاني مرة واحدة.", "The connection dropped before we could confirm saving, so there is no reference yet. Your entries are kept here; check the connection and retry once."));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  if (doneRef) {
    return (
      <div className="panel" role="status">
        <div className="flex items-center gap-3 text-emerald mb-2 font-bold">
          <CheckCircle2 size={24} aria-hidden="true" /> {t("تم تسجيل طلبك بنجاح", "Your request was saved")}
        </div>
        <p className="text-sm">
          {t("رقم المتابعة:", "Reference:")} <bdi className="tabular font-bold">{doneRef}</bdi>
        </p>
        <p className="text-xs text-muted">
          {t(
            "ده تسجيل طلب خدمة، مش موعد مؤكد ولا تثبيت سعر. هيتواصل معك فريق فرع السيوف خلال مواعيد العمل المعلنة، من غير وعد بزمن رد محدد. احتفظ بالرقم ده للمتابعة.",
            "This is a saved service request, not a confirmed appointment or a locked price. The El-Seyouf team will contact you during declared opening hours, with no promised response time. Keep this reference."
          )}
        </p>
      </div>
    );
  }

  const errorList = Object.entries(errors).filter(([, v]) => v);

  return (
    <form ref={formRef} onSubmit={submit} className="panel flex-col gap-4 premium-form" aria-label={isAr ? title : titleEn ?? title} noValidate>
      <div>
        <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{isAr ? title : titleEn ?? title}</h2>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>{isAr ? desc : descEn ?? desc}</p>
        <p className="text-xs text-muted mt-1">
          {t("بنطلب البيانات اللازمة للخدمة بس، ومش بنطلب بيانات دفع هنا. الحقول اللي عليها * مطلوبة.", "We only ask for what the service needs, and never payment details here. Fields marked * are required.")}
        </p>
      </div>

      {!online && (
        <div className="callout callout-warning text-sm" role="status">
          <WifiOff size={16} aria-hidden="true" />{" "}
          {t("أنت غير متصل. تقدر تكمل كتابة، والإرسال هيشتغل لما الاتصال يرجع.", "You are offline. You can keep typing; sending works when the connection returns.")}
        </div>
      )}
      {err && (
        <div className="callout callout-error text-sm" role="alert">
          {err}
          {errorList.length > 1 && (
            <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
              {errorList.map(([k, v]) => <li key={k}>{v}</li>)}
            </ul>
          )}
        </div>
      )}

      {carry && (
        <div className="panel-ivory">
          <h3 style={{ fontSize: "1.02rem", margin: "0 0 6px" }}>
            {t("ملخص حسابك من الحاسبة", "Your calculator summary")}
          </h3>
          <p className="text-xs text-muted" style={{ margin: "0 0 8px" }}>
            {carry.partial
              ? t("الحساب جزئي: فيه صف غير صالح أو سعر مفقود، فالإجمالي مش نهائي. التقدير استرشادي ومش رصيد ولا خصم من فاتورة، والقيمة النهائية بعد الفحص والوزن في الفرع.", "This is a partial calculation: a row was invalid or a rate missing, so the total is not final. The estimate is indicative, not credit or an invoice discount; final value follows in-branch inspection and weighing.")
              : t("التقدير استرشادي ومش رصيد ولا خصم من فاتورة، والقيمة النهائية بعد الفحص والوزن في الفرع. تقدر تعدّل الملخص قبل الإرسال.", "The estimate is indicative, not credit or an invoice discount; final value follows in-branch inspection and weighing. You can edit the summary before sending.")}
          </p>
          <div className="field">
            <label className="field-label" htmlFor={`svc-estimate-${uid}`}>{t("الملخص اللي هيتبعت مع الطلب", "Summary sent with the request")}</label>
            <textarea
              id={`svc-estimate-${uid}`} data-field="estimate_summary" className="input textarea" rows={4} maxLength={1200}
              value={extras.estimate_summary ?? ""} onChange={(e) => setExtra("estimate_summary", e.target.value)}
            />
            <span className="text-xs text-muted tabular">{(extras.estimate_summary ?? "").length}/1200</span>
          </div>
          <label className="flex items-center gap-2 text-sm mt-2" style={{ minHeight: 44, cursor: "pointer" }}>
            <input type="checkbox" data-field="carry" checked={carryConfirmed} onChange={(e) => setCarryConfirmed(e.target.checked)} aria-invalid={Boolean(errors.carry)} />
            {t("راجعت الملخص وفاهم إنه تقدير استرشادي، وطلب التقييم مش موعد مؤكد.", "I reviewed the summary and understand it is indicative; a valuation request is not a confirmed appointment.")}
          </label>
          {errors.carry && <span className="field-error" role="alert">{errors.carry}</span>}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 14 }}>
        <div className="field">
          <label className="field-label" htmlFor={`svc-name-${uid}`}>{t("الاسم الكامل *", "Full name *")}</label>
          <input
            id={`svc-name-${uid}`} data-field="name" className="input" autoComplete="name" required value={name}
            onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: "" })); }}
            aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? `svc-name-err-${uid}` : undefined}
          />
          {errors.name && <span id={`svc-name-err-${uid}`} className="field-error" role="alert">{errors.name}</span>}
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`svc-phone-${uid}`}>{t("رقم الهاتف / واتساب *", "Phone / WhatsApp *")}</label>
          <input
            id={`svc-phone-${uid}`} data-field="phone" className="input tabular" type="tel" inputMode="tel" dir="ltr"
            autoComplete="tel" required value={phone} placeholder="01012345678"
            onChange={(e) => { setPhone(e.target.value); setErrors((p) => ({ ...p, phone: "" })); }}
            onBlur={() => { const n = normalizePhone(phone); if (n) setPhone(n); }}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={`svc-phone-hint-${uid}${errors.phone ? ` svc-phone-err-${uid}` : ""}`}
          />
          <span id={`svc-phone-hint-${uid}`} className="text-xs text-muted">
            {t("الرقم اللي هيتواصل معاك عليه الفرع بخصوص الطلب ده بس. الأرقام العربية مقبولة.", "Only used by the branch for this request. Arabic numerals are accepted.")}
          </span>
          {errors.phone && <span id={`svc-phone-err-${uid}`} className="field-error" role="alert">{errors.phone}</span>}
        </div>
      </div>

      {extraFields?.map((f) => {
        const label = isAr ? f.label : f.labelEn ?? f.label;
        const hint = isAr ? f.hint : f.hintEn ?? f.hint;
        const value = extras[f.key] ?? "";
        const describedBy = [hint ? `svc-${f.key}-hint-${uid}` : "", errors[f.key] ? `svc-${f.key}-err-${uid}` : ""].filter(Boolean).join(" ") || undefined;
        const common = {
          id: `svc-${f.key}-${uid}`,
          "data-field": f.key,
          required: f.required,
          "aria-invalid": Boolean(errors[f.key]),
          "aria-describedby": describedBy,
        } as const;
        return (
          <div className="field" key={f.key}>
            <label className="field-label" htmlFor={`svc-${f.key}-${uid}`}>
              {label}{f.required ? " *" : ` (${t("اختياري", "optional")})`}
            </label>
            {f.kind === "textarea" ? (
              <textarea {...common} className="input textarea" rows={4} maxLength={f.maxLength}
                placeholder={isAr ? f.placeholder : f.placeholderEn ?? f.placeholder}
                value={value} onChange={(e) => setExtra(f.key, e.target.value)} />
            ) : f.kind === "select" || f.kind === "karat" ? (
              <select {...common} className="select" value={value} onChange={(e) => setExtra(f.key, e.target.value)}>
                <option value="">{t("اختار…", "Choose…")}</option>
                {(f.kind === "karat"
                  ? [24, 21, 18, 14].map((k) => ({ value: String(k), label: t(`عيار ${k}`, `${k}K`) }))
                      .concat([{ value: "unknown", label: t("مش متأكد من العيار", "Not sure of the karat") }])
                  : (f.options ?? []).map((o) => ({ value: o.value, label: isAr ? o.label : o.labelEn ?? o.label }))
                ).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input {...common} className={`input${f.kind === "budget" || f.kind === "weight" ? " tabular" : ""}`}
                type="text" dir={f.kind === "budget" || f.kind === "weight" ? "ltr" : undefined}
                inputMode={f.kind === "budget" || f.kind === "weight" ? "decimal" : undefined}
                autoComplete="off" maxLength={f.maxLength}
                placeholder={isAr ? f.placeholder : f.placeholderEn ?? f.placeholder}
                value={value} onChange={(e) => setExtra(f.key, e.target.value)} />
            )}
            {f.kind === "textarea" && f.maxLength && (
              <span className="text-xs text-muted tabular" aria-hidden="true">{value.length}/{f.maxLength}</span>
            )}
            {hint && <span id={`svc-${f.key}-hint-${uid}`} className="text-xs text-muted">{hint}</span>}
            {errors[f.key] && <span id={`svc-${f.key}-err-${uid}`} className="field-error" role="alert">{errors[f.key]}</span>}
          </div>
        );
      })}

      <div>
        <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}
          aria-describedby={busy || !online ? `svc-submit-note-${uid}` : undefined}>
          {busy ? t("جار الحفظ…", "Saving…") : t("إرسال الطلب وحفظ رقم متابعة", "Send request and get a reference")}
        </button>
        {(busy || !online) && (
          <span id={`svc-submit-note-${uid}`} className="text-xs text-muted" style={{ display: "block", marginTop: 6 }}>
            {busy
              ? t("بنحفظ الطلب دلوقتي، ما تدوسش تاني عشان ما يتكررش.", "Saving now; do not tap again so it is not duplicated.")
              : t("الإرسال متوقف لحد ما الاتصال يرجع، وبياناتك محفوظة هنا.", "Sending is paused until the connection returns; your entries are kept here.")}
          </span>
        )}
      </div>
    </form>
  );
}
