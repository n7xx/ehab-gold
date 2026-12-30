"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { User, LogOut, Package, Calendar, Sparkles } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { saveBudgetAlerts, useBudgetAlerts, type BudgetAlert } from "@/components/PriceAlertForm";
import { parseAlertThresholdMinor } from "@/lib/ux-integrity";

type Tab = "orders" | "bookings" | "sets" | "alerts";
const TABS: Tab[] = ["orders", "bookings", "sets", "alerts"];

export default function AccountPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const [user, setUser] = useState<{ id: string; full_name: string; email: string; role: string } | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [sets, setSets] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [phone, setPhone] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [tab, setTab] = useState<Tab>("orders");
  const [removedAlert, setRemovedAlert] = useState<{ alert: BudgetAlert; index: number } | null>(null);
  const [editingAlert, setEditingAlert] = useState<{ id: string; value: string; error: string | null } | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const alerts = useBudgetAlerts();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const base = `/${mCode}/${locale}`;

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("reset_token");
    if (token) {
      // Syncing from the emailed link (external system) into state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResetToken(token);
      window.history.replaceState(null, "", window.location.pathname);
    }
    params.then((p) => {
      setMCode("eg"); // Egypt only
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const loadAll = useCallback(async (initial = false) => {
    if (!initial) { setLoading(true); setLoadErr(null); }
    try {
      const [me, o, b, s] = await Promise.all([
        fetch("/api/v1/auth/me").then((r) => r.json()),
        fetch("/api/v1/orders").then((r) => r.json()),
        fetch("/api/v1/bookings").then((r) => r.json()),
        fetch("/api/v1/bridal/sets").then((r) => r.json()),
      ]);
      setUser(me.user ?? null);
      setOrders(o.orders ?? []);
      setBookings(b.bookings ?? []);
      setSets(s.sets ?? []);
    } catch {
      setLoadErr(t("تعذر تحميل بيانات حسابك. دي مش قائمة فاضية، دي مشكلة اتصال. جرّب تاني.", "We could not load your account data. This is a connection problem, not an empty list. Try again."));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAr]);

  // Initial account load syncs from the server; loading starts true.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadAll(true); }, [loadAll]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthErr(null);
    try {
      const res = await fetch(authMode === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authMode === "register" ? { email, password, fullName, phone, locale } : { email, password }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Generic on purpose: never reveal whether the email exists.
        setAuthErr(isAr ? j.messageAr || "بيانات الدخول غير صحيحة. راجع البريد وكلمة المرور وحاول تاني." : j.messageEn || "Sign-in details are not correct. Check the email and password and try again.");
      } else {
        setPassword("");
        await loadAll();
      }
    } catch {
      setAuthErr(t("الاتصال اتقطع قبل تأكيد الدخول. جرّب تاني لما الاتصال يرجع.", "The connection dropped before sign-in was confirmed. Retry when it returns."));
    } finally {
      setAuthBusy(false);
    }
  };


  const forgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotBusy) return;
    setForgotBusy(true);
    setForgotMsg(null);
    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale, market: mCode }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setForgotMsg(isAr ? j.messageAr || "تعذر تنفيذ الطلب دلوقتي. حاول تاني بعد شوية." : j.messageEn || "We could not process that right now. Try again shortly.");
      } else if (j.emailConfigured === false) {
        // Honest state: no SMTP configured yet, so no link was sent.
        setForgotMsg(t(
          "استعادة كلمة المرور بالبريد مش مفعّلة لسه، فما اتبعتش أي رابط. تقدر تكمل كضيف من نفس المتصفح، أو تتواصل مع فرع السيوف برقم طلبك للمساعدة. ما تبعتش كلمة مرورك لأي حد.",
          "Email password recovery is not enabled yet, so no link was sent. You can continue as a guest on this browser, or contact El-Seyouf with your order number. Never share your password with anyone."
        ));
      } else {
        setForgotMsg(t(
          "لو البريد ده مسجل عندنا، هيوصلك رابط إعادة تعيين صالح لمدة ساعة ويُستخدم مرة واحدة. راجع البريد الوارد والمزعج.",
          "If that email is registered, a one-time reset link valid for one hour is on its way. Check your inbox and spam folder."
        ));
      }
    } catch {
      setForgotMsg(t("الاتصال اتقطع قبل تأكيد الطلب. جرّب تاني لما الاتصال يرجع.", "The connection dropped before the request was confirmed. Retry when it returns."));
    } finally {
      setForgotBusy(false);
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetBusy || !resetToken) return;
    if (newPassword.length < 10) {
      setResetMsg({ ok: false, text: t("كلمة المرور لازم تكون 10 أحرف على الأقل.", "Password must be at least 10 characters.") });
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetMsg({ ok: false, text: t("كلمتا المرور مش متطابقتين.", "The two passwords do not match.") });
      return;
    }
    setResetBusy(true);
    setResetMsg(null);
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, password: newPassword }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetMsg({ ok: false, text: isAr ? j.messageAr || "رابط إعادة التعيين غير صالح أو انتهت صلاحيته." : j.messageEn || "This reset link is invalid or has expired." });
      } else {
        setResetToken(null);
        setNewPassword("");
        setConfirmPassword("");
        setAuthMode("login");
        setResetMsg({ ok: true, text: isAr ? j.messageAr : j.messageEn });
      }
    } catch {
      setResetMsg({ ok: false, text: t("الاتصال اتقطع قبل تأكيد التغيير. جرّب تاني لما الاتصال يرجع.", "The connection dropped before the change was confirmed. Retry when it returns.") });
    } finally {
      setResetBusy(false);
    }
  };

  const logout = async () => {
    await fetch("/api/v1/auth/me", { method: "POST" }).catch(() => null);
    setConfirmLogout(false);
    setUser(null);
    loadAll();
  };

  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const dir = isAr ? -1 : 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (index + dir + TABS.length) % TABS.length;
    if (e.key === "ArrowLeft") next = (index - dir + TABS.length) % TABS.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = TABS.length - 1;
    if (next !== null) {
      e.preventDefault();
      setTab(TABS[next]);
      tabRefs.current[next]?.focus();
    }
  };

  const fmtDate = (v: unknown) => {
    const d = new Date(String(v ?? ""));
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" });
  };
  const orderStatus = (s: string) =>
    ({ awaiting_payment: t("بانتظار الدفع", "Awaiting payment"), confirmed: t("مؤكد", "Confirmed"), preparing: t("قيد التجهيز", "Preparing"), ready: t("جاهز للاستلام", "Ready"), shipped: t("تم الشحن", "Shipped"), delivered: t("تم التسليم", "Delivered"), collected: t("تم الاستلام", "Collected"), cancelled: t("ملغي", "Cancelled"), on_hold: t("موقوف", "On hold") })[s] ?? s;
  const bookingStatus = (s: string) =>
    ({ confirmed: t("موعد مؤكد", "Confirmed"), pending: t("بانتظار التأكيد", "Pending confirmation"), cancelled: t("ملغي", "Cancelled"), completed: t("تمت الزيارة", "Completed"), no_show: t("لم يحضر", "No-show") })[s] ?? s;

  const tabLabel = (k: Tab) =>
    ({
      orders: t(`طلباتي (${orders.length})`, `Orders (${orders.length})`),
      bookings: t(`مواعيدي (${bookings.length})`, `Bookings (${bookings.length})`),
      sets: t(`شبكتي (${sets.length})`, `Suites (${sets.length})`),
      alerts: t(`متابعات الميزانية (${alerts.length})`, `Budget watches (${alerts.length})`),
    })[k];

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{t("حسابي وما بعد البيع", "My Account")}</span>
          <h1 className="section-title">
            {user ? t(`أهلًا، ${user.full_name}`, `Welcome, ${user.full_name}`) : t("سجل طلباتك وحجوزاتك وشبكتك", "Orders, Bookings & Saved Suites")}
          </h1>
        </div>
        {user && (
          <div className="flex gap-2 flex-wrap">
            {user.role !== "customer" && <Link href="/admin" className="btn btn-dark btn-sm">{t("لوحة الإدارة", "Admin Console")}</Link>}
            {confirmLogout ? (
              <>
                <span className="text-sm" role="status">{t("متأكد من تسجيل الخروج؟", "Sign out?")}</span>
                <button type="button" className="btn btn-dark btn-sm" onClick={logout}>{t("أيوه، خروج", "Yes, sign out")}</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmLogout(false)}>{t("إلغاء", "Cancel")}</button>
              </>
            ) : (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmLogout(true)}>
                <LogOut size={14} aria-hidden="true" /> {t("تسجيل الخروج", "Sign Out")}
              </button>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-muted mb-4">
        {t(
          "على جهاز مشترك، سجّل خروجك بعد ما تخلص. طلبات وحجوزات الضيف على نفس المتصفح تظهر هنا، وربطها بحسابك بيتم بعد تسجيل الدخول والتحقق، مش تلقائيًا لأي حساب تاني.",
          "On a shared device, sign out when you finish. Guest orders and bookings on this browser appear here; linking them to your account happens after sign-in and verification, never automatically to someone else's account."
        )}
      </p>

      {loadErr && (
        <div className="callout callout-error mb-4" role="alert">
          {loadErr}{" "}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => loadAll()}>{t("حاول تاني", "Retry")}</button>
        </div>
      )}

      {resetMsg && !resetToken && (
        <div className={`callout mb-4 ${resetMsg.ok ? "" : "callout-error"}`} role="status">{resetMsg.text}</div>
      )}

      {resetToken && (
        <div className="panel mb-6 premium-form" style={{ maxWidth: 460 }}>
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem" }}>
            <User size={18} aria-hidden="true" /> {t("تعيين كلمة مرور جديدة", "Set a new password")}
          </h2>
          <p className="text-sm text-muted mb-3">
            {t(
              "الرابط ده يُستخدم مرة واحدة. بعد التعيين هيتم تسجيل خروج كل الجلسات السابقة.",
              "This link works once. After resetting, all previous sessions are signed out."
            )}
          </p>
          {resetMsg && !resetMsg.ok && <div className="callout callout-error text-sm mb-3" role="alert">{resetMsg.text}</div>}
          <form onSubmit={resetPassword} className="flex-col gap-3" aria-busy={resetBusy}>
            <div className="field">
              <label className="field-label" htmlFor="reset-new-password">{t("كلمة المرور الجديدة *", "New password *")}</label>
              <input id="reset-new-password" className="input" dir="ltr" type="password" autoComplete="new-password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} aria-describedby="reset-password-hint" />
              <span id="reset-password-hint" className="text-xs text-muted">{t("10 أحرف على الأقل.", "At least 10 characters.")}</span>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="reset-confirm-password">{t("تأكيد كلمة المرور *", "Confirm password *")}</label>
              <input id="reset-confirm-password" className="input" dir="ltr" type="password" autoComplete="new-password" required minLength={10} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-dark" disabled={resetBusy} aria-busy={resetBusy}>
              {resetBusy ? t("جار التعيين…", "Resetting…") : t("تعيين كلمة المرور", "Set password")}
            </button>
            <button type="button" className="btn-link text-sm" onClick={() => { setResetToken(null); setResetMsg(null); }}>
              {t("إلغاء والعودة لتسجيل الدخول", "Cancel and back to sign in")}
            </button>
          </form>
        </div>
      )}

      {!user && !loading && !resetToken && (
        <div className="panel mb-6 premium-form" style={{ maxWidth: 460 }}>
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem" }}>
            <User size={18} aria-hidden="true" /> {authMode === "register" ? t("إنشاء حساب جديد", "Create account") : t("تسجيل الدخول (اختياري لعرض طلبات الضيف)", "Sign In (optional for guest orders)")}
          </h2>
          {authErr && <div className="callout callout-error text-sm mb-3" role="alert">{authErr}</div>}
          <div className="flex gap-2 mb-3" role="group" aria-label={t("الدخول أو إنشاء حساب", "Sign in or register")}>
            <button type="button" aria-pressed={authMode === "login"} className={`btn btn-sm ${authMode === "login" ? "btn-dark" : "btn-outline"}`} onClick={() => setAuthMode("login")}>{t("دخول", "Sign in")}</button>
            <button type="button" aria-pressed={authMode === "register"} className={`btn btn-sm ${authMode === "register" ? "btn-dark" : "btn-outline"}`} onClick={() => setAuthMode("register")}>{t("حساب جديد", "New account")}</button>
          </div>
          <form onSubmit={login} className="flex-col gap-3" aria-busy={authBusy}>
            {authMode === "register" && (
              <div className="field">
                <label className="field-label" htmlFor="account-name">{t("الاسم الكامل *", "Full name *")}</label>
                <input id="account-name" className="input" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
            )}
            {authMode === "register" && (
              <div className="field">
                <label className="field-label" htmlFor="account-phone">{t("رقم الهاتف *", "Phone *")}</label>
                <input id="account-phone" className="input" dir="ltr" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" />
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="account-email">{t("البريد الإلكتروني *", "Email *")}</label>
              <input id="account-email" className="input" dir="ltr" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="account-password">{t("كلمة المرور *", "Password *")}</label>
              <input id="account-password" className="input" dir="ltr" type="password" autoComplete={authMode === "register" ? "new-password" : "current-password"} required minLength={authMode === "register" ? 10 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="account-password-hint" />
              <span id="account-password-hint" className="text-xs text-muted">{authMode === "register" ? t("10 أحرف على الأقل.", "At least 10 characters.") : ""}</span>
            </div>
            <button type="submit" className="btn btn-dark" disabled={authBusy} aria-busy={authBusy}>
              {authBusy ? t("جار التحقق…", "Checking…") : authMode === "register" ? t("إنشاء الحساب", "Create account") : t("دخول", "Sign In")}
            </button>
          </form>
          {authMode === "login" && (
            <div className="mt-3">
              <button type="button" className="btn-link text-sm" aria-expanded={showReset} onClick={() => setShowReset((v) => !v)}>
                {t("نسيت كلمة المرور؟", "Forgot your password?")}
              </button>
              {showReset && (
                <form onSubmit={forgotPassword} className="panel-ivory text-sm mt-2 flex-col gap-3" aria-busy={forgotBusy}>
                  <p className="text-sm">
                    {t(
                      "اكتب بريدك المسجل وهنبعتلك رابط إعادة تعيين صالح لمدة ساعة ويُستخدم مرة واحدة.",
                      "Enter your registered email and we will send a one-time reset link valid for one hour."
                    )}
                  </p>
                  <div className="field">
                    <label className="field-label" htmlFor="forgot-email">{t("البريد الإلكتروني *", "Email *")}</label>
                    <input id="forgot-email" className="input" dir="ltr" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
                  </div>
                  <button type="submit" className="btn btn-dark btn-sm" disabled={forgotBusy} aria-busy={forgotBusy}>
                    {forgotBusy ? t("جار الإرسال…", "Sending…") : t("ابعت رابط إعادة التعيين", "Send reset link")}
                  </button>
                  {forgotMsg && <div className="callout text-sm" role="status">{forgotMsg}</div>}
                  <p className="text-xs text-muted">
                    {t("ما تبعتش كلمة مرورك لأي حد. ", "Never share your password with anyone. ")}
                    <Link href={`${base}/contact`} className="btn-link">{t("تواصل مع الفرع", "Contact the branch")}</Link>
                  </p>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 flex-wrap mb-4" role="tablist" aria-label={t("أقسام حسابي", "Account sections")}>
        {TABS.map((k, i) => (
          <button key={k} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`account-tab-${k}`}
            aria-selected={tab === k} aria-controls={`account-panel-${k}`} tabIndex={tab === k ? 0 : -1}
            className={`tab-pill ${tab === k ? "active" : ""}`} onClick={() => setTab(k)} onKeyDown={(e) => onTabKey(e, i)}>
            {tabLabel(k)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="panel" aria-busy="true" role="status">
          <p className="text-sm text-muted">{t("بنحمّل طلباتك ومواعيدك وشبكتك…", "Loading your orders, bookings, and suites…")}</p>
          <div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" />
        </div>
      ) : (
        <div role="tabpanel" id={`account-panel-${tab}`} aria-labelledby={`account-tab-${tab}`}>
          {tab === "alerts" && (
            <div className="panel mb-6">
              <h2 style={{ fontSize: "1.15rem", marginBottom: 8 }}>{t("متابعات الميزانية المحفوظة", "Saved budget watches")}</h2>
              <p className="text-xs text-muted mb-3">
                {t("محفوظة في هذا المتصفح فقط؛ التنبيهات الخارجية مش مفعّلة في نسخة العرض، والحالة تظهر هنا.", "Stored in this browser only; external notifications are not enabled in the demo, and status shows here.")}
              </p>
              {removedAlert && (
                <div className="callout callout-warning text-sm mb-3" role="status">
                  {t("اتلغت المتابعة.", "Watch removed.")}{" "}
                  <button type="button" className="btn-link" onClick={() => {
                    const next = [...alerts];
                    next.splice(Math.min(removedAlert.index, next.length), 0, removedAlert.alert);
                    saveBudgetAlerts(next);
                    setRemovedAlert(null);
                  }}>{t("تراجع", "Undo")}</button>
                </div>
              )}
              {alerts.length === 0 ? (
                <p className="text-sm text-muted">
                  {t("لا متابعات بعد. ", "No watches yet. ")}
                  <Link href={`${base}/prices`} className="btn-link">{t("ابدأ من صفحة الأسعار", "Start from prices")}</Link>
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {alerts.map((a, i) => (
                    <div key={a.id} className="panel-ivory flex justify-between items-center gap-2 text-sm flex-wrap" style={{ padding: 12 }}>
                      <div>
                        <div className="font-bold">{a.label}</div>
                        <span className="text-xs text-muted">
                          {t("عند أو تحت", "At or below")} <bdi className="tabular">{formatMoney(a.thresholdMinor, locale)}</bdi>
                          {a.variantLabel ? ` • ${a.variantLabel}` : ""}
                          {a.createdAt ? ` • ${fmtDate(a.createdAt)}` : ""}
                        </span>
                      </div>
                      {editingAlert?.id === a.id ? (
                        <span className="flex gap-1 items-center flex-wrap">
                          <input className="input tabular" style={{ width: 140, minHeight: 44 }} inputMode="decimal"
                            aria-label={t(`حد متابعة ${a.label} الجديد بالجنيه`, `New threshold for ${a.label} in EGP`)}
                            aria-invalid={Boolean(editingAlert.error)}
                            value={editingAlert.value}
                            onChange={(e) => setEditingAlert({ ...editingAlert, value: e.target.value, error: null })} />
                          <button type="button" className="btn btn-dark btn-sm" style={{ minHeight: 44 }}
                            onClick={() => {
                              const minor = parseAlertThresholdMinor(editingAlert.value);
                              if (minor === null) {
                                setEditingAlert({ ...editingAlert, error: t("حد غير صحيح: اكتب رقمًا موجبًا مثل ٣٠٠٠٠.", "Invalid threshold: enter a positive amount such as 30000.") });
                                return;
                              }
                              saveBudgetAlerts(alerts.map((x) => (x.id === a.id ? { ...x, thresholdMinor: minor, active: true } : x)));
                              setEditingAlert(null);
                            }}>
                            {t("حفظ الحد", "Save threshold")}
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                            onClick={() => setEditingAlert(null)}>
                            {t("إلغاء التعديل", "Cancel edit")}
                          </button>
                          {editingAlert.error && <span className="field-error" role="alert">{editingAlert.error}</span>}
                        </span>
                      ) : (
                        <span className="flex gap-1 flex-wrap">
                          <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }}
                            aria-label={t(`تعديل حد متابعة ${a.label}`, `Edit watch threshold for ${a.label}`)}
                            onClick={() => setEditingAlert({ id: a.id, value: String(a.thresholdMinor / 100), error: null })}>
                            {t("تعديل الحد", "Edit threshold")}
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }} aria-label={t(`إلغاء متابعة ${a.label}`, `Stop watching ${a.label}`)}
                            onClick={() => { setRemovedAlert({ alert: a, index: i }); saveBudgetAlerts(alerts.filter((x) => x.id !== a.id)); }}>
                            {t("إلغاء المتابعة", "Stop watching")}
                          </button>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "orders" && (
            <div className="panel">
              <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
                <Package size={18} color="#79531D" aria-hidden="true" /> {t(`طلباتي (${orders.length})`, `Orders (${orders.length})`)}
              </h2>
              {orders.length === 0 ? (
                <p className="text-sm text-muted">
                  {t("لا توجد طلبات مسجلة بهذه الجلسة بعد. ", "No orders in this session yet. ")}
                  <Link href={`${base}/shop`} className="btn-link">{t("تصفح القطع", "Browse pieces")}</Link>
                  {" · "}
                  <Link href={`${base}/track`} className="btn-link">{t("تتبع طلب برقمه", "Track by order number")}</Link>
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {orders.map((o) => (
                    <Link href={`${base}/orders/${o.id}/confirmation`} key={String(o.id)} className="panel-ivory flex justify-between items-center text-sm gap-3 flex-wrap" style={{ padding: 12 }}
                      aria-label={t(`طلب ${String(o.order_number)}، ${orderStatus(String(o.status))}`, `Order ${String(o.order_number)}, ${orderStatus(String(o.status))}`)}>
                      <div>
                        <div className="font-bold tabular"><bdi>{String(o.order_number)}</bdi></div>
                        <span className="badge badge-gold">{orderStatus(String(o.status))}</span>
                        {o.created_at ? <span className="text-xs text-muted"> {fmtDate(o.created_at)}</span> : null}
                      </div>
                      <bdi className="tabular font-bold">{formatMoney(Number(o.total_minor), locale)}</bdi>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "bookings" && (
            <div className="panel">
              <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
                <Calendar size={18} color="#79531D" aria-hidden="true" /> {t(`مواعيدي (${bookings.length})`, `Bookings (${bookings.length})`)}
              </h2>
              {bookings.length === 0 ? (
                <p className="text-sm text-muted">
                  {t("لا توجد حجوزات مواعيد بعد. ", "No showroom bookings yet. ")}
                  <Link href={`${base}/book`} className="btn-link">{t("احجز زيارة", "Book a visit")}</Link>
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {bookings.map((b) => (
                    <div key={String(b.id)} className="panel-ivory text-sm" style={{ padding: 12 }}>
                      <div className="flex justify-between font-bold gap-3 flex-wrap">
                        <bdi className="tabular">{String(b.booking_number)}</bdi>
                        <span className="badge badge-emerald">{bookingStatus(String(b.status))}</span>
                      </div>
                      <div className="text-xs text-muted mt-1">
                        <bdi className="tabular">{fmtDate(b.slot_date) || String(b.slot_date)} • {String(b.slot_time)}</bdi>
                      </div>
                      <p className="text-xs text-muted mt-1">
                        {t("للتعديل أو الإلغاء تواصل مع الفرع برقم الحجز، عشان ما يتلغيش موعد بالغلط.", "To change or cancel, contact the branch with the booking reference so nothing is cancelled by mistake.")}{" "}
                        <Link href={`${base}/contact`} className="btn-link">{t("تواصل", "Contact")}</Link>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "sets" && (
            <div className="panel">
              <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
                <Sparkles size={18} color="#79531D" aria-hidden="true" /> {t(`تشكيلات الشبكة المحفوظة (${sets.length})`, `Saved Suites (${sets.length})`)}
              </h2>
              <p className="text-xs text-muted mb-3">
                {t("حفظ التشكيلة مش حجز مخزون ولا تثبيت سعر؛ الأسعار والتوفر بيتأكدوا عند التجربة أو الطلب.", "Saving a suite does not reserve stock or lock a price; prices and availability are confirmed at try-on or ordering.")}
              </p>
              {sets.length === 0 ? (
                <p className="text-sm text-muted">
                  {t("لم تحفظي تشكيلة شبكة بعد. ", "No saved bridal suites yet. ")}
                  <Link href={`${base}/bridal/builder`} className="btn-link">{t("كوّني شبكتك", "Build your shabka")}</Link>
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {sets.map((s) => (
                    <div key={String(s.id)} className="panel-ivory text-sm" style={{ padding: 12 }}>
                      <div className="font-bold">{String(s.title)}</div>
                      <div className="text-xs text-muted mt-1">
                        {t("الميزانية:", "Budget:")} <bdi className="tabular">{formatMoney(Number(s.budget_minor), locale)}</bdi>
                        {s.created_at ? ` • ${fmtDate(s.created_at)}` : ""}
                      </div>
                      <Link href={`${base}/bridal/builder`} className="btn-link text-xs">{t("افتح منشئ الشبكة", "Open the bridal builder")}</Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
