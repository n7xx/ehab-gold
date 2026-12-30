"use client";

import React, { useState, useSyncExternalStore } from "react";
import { parseAlertThresholdMinor } from "@/lib/ux-integrity";
import { formatMoney, type Locale } from "@/lib/format";

/**
 * EG-073 budget alert. No messaging channel is approved yet, so alerts are
 * saved locally in this browser / account view only. Nothing is sent.
 */
export interface BudgetAlert {
  id: string;
  targetType: "gram" | "product" | "bridal";
  label: string;
  variantLabel?: string;
  thresholdMinor: number;
  lastSeenMinor: number | null;
  active: boolean;
  createdAt: string;
}

export const BUDGET_ALERTS_KEY = "eg-budget-alerts-v1";

export function loadBudgetAlerts(): BudgetAlert[] {
  try {
    const raw = window.localStorage.getItem(BUDGET_ALERTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as BudgetAlert[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let alertsCache: BudgetAlert[] | null = null;

export function saveBudgetAlerts(alerts: BudgetAlert[]) {
  alertsCache = alerts;
  try {
    window.localStorage.setItem(BUDGET_ALERTS_KEY, JSON.stringify(alerts));
    window.dispatchEvent(new Event("eg-budget-alerts-changed"));
  } catch {
    /* storage unavailable */
  }
}

const EMPTY_ALERTS: BudgetAlert[] = [];

/** Reactive view of locally saved budget watches (no server, no sending). */
export function useBudgetAlerts(): BudgetAlert[] {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("eg-budget-alerts-changed", onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener("eg-budget-alerts-changed", onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => {
      if (alertsCache === null) alertsCache = loadBudgetAlerts();
      return alertsCache;
    },
    () => EMPTY_ALERTS
  );
}

/** True only on the single crossing from above the threshold to at/below it. */
export function alertCrossed(prevMinor: number | null, currentMinor: number, thresholdMinor: number): boolean {
  return prevMinor !== null && prevMinor > thresholdMinor && currentMinor <= thresholdMinor;
}

export function PriceAlertForm({
  locale,
  current21Egp,
  target,
}: {
  locale: Locale;
  current21Egp?: number;
  target?: {
    type: "product" | "bridal";
    label: string;
    variantLabel?: string;
    currentMinor: number;
    defaultThresholdMinor?: number;
  };
}) {
  const isAr = locale === "ar";
  const [karat, setKarat] = useState(21);
  const defaultEgp = target
    ? Math.round((target.defaultThresholdMinor ?? target.currentMinor) / 100)
    : Math.max(0, (current21Egp ?? 0) - 100);
  const [threshold, setThreshold] = useState(String(defaultEgp));
  const [consent, setConsent] = useState(false);
  const saved = useBudgetAlerts();
  const [msg, setMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");

  const label = target ? target.label : isAr ? `جرام عيار ${karat}` : `${karat}K gram`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setMsg(null);
    const thresholdMinor = parseAlertThresholdMinor(threshold);
    if (thresholdMinor === null) {
      setErr(isAr
        ? "اكتب حدًا صحيحًا أكبر من صفر وبحد أقصى منزلتين عشريتين (يقبل ٣٠٠٠٠ أو 30,000). لا نقبل abc أو صفر أو رقمًا سالبًا."
        : "Enter a valid threshold above zero with at most two decimals (30,000 accepted). Junk, zero and negatives are rejected.");
      return;
    }
    if (!consent) {
      setErr(isAr ? "لازم توافق على حفظ المتابعة محليًا أولًا." : "Please consent to saving the watch locally first.");
      return;
    }
    const currentMinor = target ? target.currentMinor : (current21Egp ?? 0) * 100;
    const all = loadBudgetAlerts();
    if (editingId) {
      const next = all.map((a) => (a.id === editingId ? { ...a, thresholdMinor, active: true } : a));
      saveBudgetAlerts(next);
      setEditingId(null);
      setMsg(isAr
        ? "اتعدّل حد المتابعة. الحفظ محلي في هذا المتصفح فقط، ولا إرسال حقيقي مفعّل حاليًا."
        : "Watch threshold updated. Saved locally in this browser only; no real sending is active yet.");
      return;
    }
    if (all.some((a) => a.active && a.label === label && a.variantLabel === target?.variantLabel && a.thresholdMinor === thresholdMinor)) {
      setMsg(isAr ? "المتابعة دي محفوظة بالفعل بنفس الحد، مش هنكررها." : "This watch is already saved at the same threshold.");
      return;
    }
    const alert: BudgetAlert = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      targetType: target ? target.type : "gram",
      label,
      variantLabel: target?.variantLabel,
      thresholdMinor,
      lastSeenMinor: currentMinor > 0 ? currentMinor : null,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const next = [alert, ...all].slice(0, 30);
    saveBudgetAlerts(next);
    setMsg(
      currentMinor > 0 && currentMinor <= thresholdMinor
        ? isAr ? "محفوظة، وهي أصلًا داخل ميزانيتك دلوقتي. المتابعة داخل حسابك/هذا المتصفح فقط، لا رسائل تُرسل حاليًا."
               : "Saved, and already within your budget. Account/this browser only; no messages are sent yet."
        : isAr ? "تم حفظ المتابعة داخل حسابك/هذا المتصفح فقط. لا توجد قناة إرسال مفعلة، فلن تصلك رسالة الآن، وستظهر الحالة هنا وفي حسابك."
               : "Watch saved in your account/this browser only. No sending channel is active, so no message will be sent."
    );
  };

  const remove = (id: string) => {
    saveBudgetAlerts(loadBudgetAlerts().filter((a) => a.id !== id));
  };

  const mine = saved.filter(
    (a) => a.label === label && (target ? a.variantLabel === target.variantLabel : !a.variantLabel)
  );
  const startEdit = (a: BudgetAlert) => {
    setEditingId(a.id);
    setThreshold(String(a.thresholdMinor / 100));
    setConsent(true);
    setErr(null);
    setMsg(isAr ? "عدّل الحد ثم احفظ. الإلغاء الكامل من زرار إلغاء المتابعة." : "Edit the threshold, then save. Use Stop watching to cancel entirely.");
  };

  return (
    <div className="flex-col gap-2">
      <form onSubmit={submit} className="flex-col gap-2" aria-label={isAr ? "تنبيه الميزانية" : "Budget alert"}>
        {!target && (
          <div className="field">
            <label className="field-label" htmlFor={`alert-karat-${uid}`}>{isAr ? "العيار" : "Karat"}</label>
            <select id={`alert-karat-${uid}`} className="select" value={karat} onChange={(e) => { setKarat(Number(e.target.value)); setEditingId(null); }}>
              <option value={21}>21K</option><option value={24}>24K</option><option value={18}>18K</option><option value={14}>14K</option>
            </select>
          </div>
        )}
        <div className="field">
          <label className="field-label" htmlFor={`alert-threshold-${uid}`}>
            {target
              ? isAr ? `بلغني لما «${target.label}» تدخل ميزانيتي (ج.م، قبل الشحن)` : `Alert me when "${target.label}" enters my budget (EGP, before shipping)`
              : isAr ? "بلغني لما الجرام ينزل عند أو تحت (ج.م)" : "Alert me at or below (EGP per gram)"}
          </label>
          <input id={`alert-threshold-${uid}`} className="input tabular" inputMode="decimal" value={threshold}
            onChange={(e) => setThreshold(e.target.value)} aria-describedby={`alert-hint-${uid}`} />
          <span id={`alert-hint-${uid}`} className="text-xs text-muted">
            {target?.variantLabel ? (isAr ? `المتابعة على نفس المقاس/المتغير: ${target.variantLabel}. ` : `Same size/variant: ${target.variantLabel}. `) : ""}
            {isAr ? "الإجمالي قبل الشحن، وبشرط توفر القطعة وحداثة مصدر السعر. تنبيه واحد عند عبور الحد، لا عند كل تحديث."
                  : "Total before shipping, subject to availability and a fresh price source. One alert on crossing, not every update."}
          </span>
        </div>
        <label className="flex items-start gap-2 text-xs text-secondary">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{isAr ? "أوافق على حفظ المتابعة داخل حسابي/هذا المتصفح فقط. أفهم أنه لا إرسال حقيقيًا (واتساب/بريد) مفعل حاليًا."
                      : "I agree to save this watch in my account/this browser only. No real WhatsApp/email sending is active yet."}</span>
        </label>
        {err && <div className="callout callout-error text-xs" role="alert">{err}</div>}
        {msg && <div className="callout callout-success text-xs" role="status">{msg}</div>}
        <div className="flex gap-2 flex-wrap">
          <button type="submit" className="btn btn-dark btn-sm" style={{ minHeight: 44 }}>
            {editingId ? (isAr ? "احفظ تعديل الحد" : "Save threshold change") : isAr ? "احفظ المتابعة" : "Save watch"}
          </button>
          {editingId && (
            <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
              onClick={() => { setEditingId(null); setMsg(null); }}>
              {isAr ? "إلغاء التعديل" : "Cancel edit"}
            </button>
          )}
        </div>
      </form>
      {mine.length > 0 && (
        <ul className="flex-col gap-1 text-xs" aria-label={isAr ? "متابعاتي المحفوظة" : "My saved watches"}>
          {mine.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2">
              <span>{a.label} — {isAr ? "عند أو تحت" : "at or below"} <bdi className="tabular font-semibold">{formatMoney(a.thresholdMinor, locale)}</bdi></span>
              <span className="flex gap-1">
                <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                  aria-label={isAr ? `تعديل حد متابعة ${a.label}` : `Edit watch threshold for ${a.label}`}
                  onClick={() => startEdit(a)}>{isAr ? "تعديل الحد" : "Edit threshold"}</button>
                <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                  aria-label={isAr ? `إلغاء متابعة ${a.label}` : `Stop watching ${a.label}`}
                  onClick={() => remove(a.id)}>{isAr ? "إلغاء المتابعة" : "Stop watching"}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
