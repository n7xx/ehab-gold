"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  TrendingUp,
  Calendar,
  Package,
  ShieldAlert,
  RefreshCw,
  LogOut,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Boxes,
  FileText,
} from "lucide-react";
import { BrandEmblem } from "@/components/BrandEmblem";
import { formatGrams, formatMarketTime, formatMoney } from "@/lib/format";

type Tab = "overview" | "prices" | "bookings" | "orders" | "products" | "inventory" | "settings" | "audit";

export default function AdminPage() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [unauth, setUnauth] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");

  // Login
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Price proposal
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [variants, setVariants] = useState<Array<Record<string, unknown>>>([]);
  const [adminUnits, setAdminUnits] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [editForm, setEditForm] = useState({ nameAr: "", nameEn: "", categorySlug: "rings", karat: 21, workmanshipEgpPerGram: 250, imageUrl: "", status: "active", featured: false });
  const [variantForm, setVariantForm] = useState({ labelAr: "", labelEn: "", weightGrams: 5, sizeValue: "", quantity: 1 });
  const [variantQty, setVariantQty] = useState<Record<string, string>>({});
  const [unitQty, setUnitQty] = useState<Record<string, string>>({});
  const [siteSettings, setSiteSettings] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [prodForm, setProdForm] = useState({ nameAr: "", nameEn: "", categorySlug: "rings", karat: 21, weightGrams: 5, workmanshipEgpPerGram: 250, imageUrl: "/images/ring-solitaire.jpg", quantity: 1 });
  const [new21Rate, setNew21Rate] = useState("5590");
  const [reason, setReason] = useState("تحديث تجريبي لاختبار ثبات الفواتير السابقة");

  const load = async () => {
    setErr(null);
    const res = await fetch("/api/v1/admin/overview", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) {
      setUnauth(true);
      setData(null);
      return;
    }
    if (res.ok) {
      setUnauth(false);
      setData(await res.json());
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/admin/overview", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) { setUnauth(true); setData(null); return; }
        if (res.ok) { setUnauth(false); setData(await res.json()); }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.messageAr || "بيانات الدخول غير صحيحة.");
    else load();
  };

  const logout = async () => {
    await fetch("/api/v1/auth/me", { method: "POST" });
    load();
  };

  const proposeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null); setErr(null);
    const res = await fetch("/api/v1/admin/rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "propose", sell21Egp: Number(new21Rate), reason }),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.messageAr || "فشل الاقتراح");
    else { setMsg("تم تسجيل اقتراح السعر — بانتظار اعتماد مدير النظام (فصل الصلاحيات)."); load(); }
  };

  const approveRate = async (proposalId: string) => {
    setMsg(null); setErr(null);
    const res = await fetch("/api/v1/admin/rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve", proposalId }),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.messageAr || "الاعتماد يتطلب صلاحية admin.");
    else { setMsg("تم اعتماد وتفعيل السعر الجديد. الفواتير السابقة لم تتغير!"); load(); }
  };

  const togglePause = async (paused: boolean) => {
    const res = await fetch("/api/v1/admin/rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_pause", paused, reason: paused ? "إيقاف طوارئ من لوحة الإدارة" : "استئناف التسعير" }),
    });
    if (res.ok) {
      setMsg(paused ? "تم إيقاف التسعير وعروض الدفع مؤقتًا (التصفح وحجز المواعيد يعملان)." : "تم استئناف التسعير بنجاح.");
      load();
    }
  };

  const bookingAction = async (bookingId: string, action: "check_in" | "convert_to_order") => {
    setMsg(null); setErr(null);
    const res = await fetch("/api/v1/admin/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId, action }),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.messageAr || "تعذر تنفيذ الإجراء");
    else {
      setMsg(action === "check_in" ? "تم تسجيل حضور العميل في فرع السيوف." : `تم تحويل الحجز إلى طلب نقطة بيع (${j.orderNumber}) وتطبيق العربون مرة واحدة فقط.`);
      load();
    }
  };

  const loadProducts = async () => {
    const res = await fetch("/api/v1/admin/products", { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      setProducts(j.products ?? []);
      setVariants(j.variants ?? []);
      setAdminUnits(j.units ?? []);
      setCategories(j.categories ?? []);
    }
  };

  const loadSettings = async () => {
    const res = await fetch("/api/v1/admin/settings", { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(j.settings ?? {})) out[k] = String(v ?? "");
      setSiteSettings(out);
    }
  };

  const uploadImage = async (file: File | undefined, apply: (url: string) => void) => {
    if (!file) return;
    setUploading(true); setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) setErr(j.messageAr || "تعذر رفع الصورة.");
      else { apply(j.url); setMsg("تم رفع الصورة إلى التخزين الدائم."); }
    } finally { setUploading(false); }
  };

  const selectProduct = (pr: Record<string, unknown>) => {
    setSelectedId(String(pr.id));
    setEditForm({
      nameAr: String(pr.name_ar ?? ""), nameEn: String(pr.name_en ?? ""),
      categorySlug: String(pr.category_slug ?? "rings"), karat: Number(pr.karat ?? 21),
      workmanshipEgpPerGram: Number(pr.workmanship_value ?? 0) / 100,
      imageUrl: String(pr.image_url ?? ""), status: String(pr.status ?? "active"),
      featured: Boolean(pr.featured),
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    const res = await fetch("/api/v1/admin/products", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: selectedId, ...editForm }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setErr(j.messageAr || j.code || "تعذر حفظ المنتج.");
    else { setMsg("تم حفظ تعديلات المنتج والمصنعية، وتظهر في المتجر والبحث."); loadProducts(); }
  };

  const deleteProduct = async (productId: string) => {
    if (!confirm("أرشفة هذا المنتج وإخفاؤه من المتجر؟")) return;
    const res = await fetch(`/api/v1/admin/products?productId=${encodeURIComponent(productId)}`, { method: "DELETE" });
    if (res.ok) { setMsg("تمت أرشفة المنتج."); setSelectedId(""); loadProducts(); }
    else setErr("تعذر أرشفة المنتج.");
  };

  const createVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) { setErr("اختر منتجا أولا من زر تعديل."); return; }
    const res = await fetch("/api/v1/admin/variants", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: selectedId, labelAr: variantForm.labelAr, labelEn: variantForm.labelEn,
        weightGrams: variantForm.weightGrams, quantity: variantForm.quantity,
        sizeValue: variantForm.sizeValue ? Number(variantForm.sizeValue) : null,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setErr(j.messageAr || j.code || "تعذر إنشاء المتغير.");
    else { setMsg(`تم إنشاء المتغير ${j.sku}.`); loadProducts(); }
  };

  const saveVariantQty = async (variantId: string) => {
    const qty = Number(variantQty[variantId]);
    if (!Number.isInteger(qty) || qty < 0) { setErr("أدخل كمية صحيحة."); return; }
    const res = await fetch("/api/v1/admin/variants", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId, availableQuantity: qty }),
    });
    if (res.ok) { setMsg("تم تحديث مخزون المتغير."); loadProducts(); }
    else setErr("تعذر تحديث المخزون.");
  };

  const deleteVariant = async (variantId: string) => {
    if (!confirm("حذف هذا المتغير وتصفير مخزونه المتاح؟")) return;
    const res = await fetch(`/api/v1/admin/variants?variantId=${encodeURIComponent(variantId)}`, { method: "DELETE" });
    const j = await res.json().catch(() => ({}));
    if (res.ok) { setMsg("تم حذف المتغير."); loadProducts(); }
    else setErr(j.messageAr || "تعذر حذف المتغير.");
  };

  const saveUnitQty = async (unitId: string) => {
    const qty = Number(unitQty[unitId]);
    if (!Number.isInteger(qty) || qty < 0) { setErr("أدخل كمية صحيحة."); return; }
    const res = await fetch("/api/v1/admin/inventory", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unitId, quantity: qty }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) { setMsg("تم تحديث كمية الوحدة."); loadProducts(); load(); }
    else setErr(j.messageAr || "تعذر تحديث الوحدة.");
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = ["delivery_flat_egp_minor","delivery_max_insured_minor","gift_wrap_luxury_minor","engraving_fee_minor","booking_deposit_minor","quote_ttl_seconds","hold_ttl_seconds"];
    const payload: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(siteSettings)) payload[k] = numeric.includes(k) ? Number(v) : v;
    const res = await fetch("/api/v1/admin/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: payload }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setErr(j.messageAr || j.code || "تعذر حفظ الإعدادات.");
    else { setMsg("تم حفظ إعدادات الموقع في قاعدة البيانات."); loadSettings(); }
  };

  const createProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null); setErr(null);
    const res = await fetch("/api/v1/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prodForm),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.code || "تعذر إنشاء المنتج");
    else { setMsg(`تم إنشاء المنتج ${j.slug} وإضافته للمخزون.`); loadProducts(); load(); }
  };

  const patchProduct = async (productId: string, patch: Record<string, unknown>) => {
    const res = await fetch("/api/v1/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, ...patch }),
    });
    if (res.ok) { setMsg("تم تحديث المنتج."); loadProducts(); }
    else setErr("تعذر تحديث المنتج.");
  };

  const changeOrderStatus = async (orderId: string, status: string) => {
    setMsg(null); setErr(null);
    const res = await fetch("/api/v1/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, status }),
    });
    const j = await res.json();
    if (!res.ok) setErr(j.messageAr || "تعذر تغيير حالة الطلب.");
    else { setMsg(`تم نقل الطلب إلى ${status}.`); load(); }
  };

  const resetDemo = async () => {
    if (!confirm("هل تريد إعادة ضبط بيانات العرض التجريبية (120 تصميمًا)؟")) return;
    const res = await fetch("/api/v1/admin/reset", { method: "POST" });
    if (res.ok) { setMsg("تمت إعادة ضبط بيانات العرض بنجاح."); load(); }
    else setErr("يتطلب صلاحية مدير النظام.");
  };

  if (unauth) {
    return (
      <div style={{ minHeight: "100vh", background: "var(--charcoal)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <div className="panel" style={{ width: "100%", maxWidth: 440 }}>
          <div className="flex items-center gap-3 mb-4">
            <BrandEmblem size={40} />
            <div>
              <h1 style={{ fontSize: "1.35rem", margin: 0 }}>لوحة إدارة قصر إيهاب</h1>
              <span className="text-xs text-muted">صلاحيات RBAC متعددة الأدوار</span>
            </div>
          </div>
          {err && <div className="callout callout-error text-sm mb-3">{err}</div>}
          <form onSubmit={login} className="flex-col gap-3">
            <div className="field">
              <label className="field-label" htmlFor="admin-identifier">اسم المستخدم أو البريد الإلكتروني</label>
              <input id="admin-identifier" className="input" dir="ltr" type="text" autoComplete="username" placeholder="ehabgold_admin" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="admin-password">كلمة المرور</label>
              <input id="admin-password" className="input" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-dark btn-lg">دخول إلى لوحة الإدارة</button>
          </form>
          <div className="text-xs text-muted mt-4">
            <Link href="/eg/ar" className="btn-link">← العودة لواجهة المتجر</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div style={{ padding: 40, textAlign: "center" }}>جاري تحميل لوحة العمليات...</div>;
  }

  const kpis = data.kpis as Record<string, number>;
  const rate = data.rate as Record<string, unknown>;
  const paused = Boolean(data.paused);
  const user = data.user as { full_name: string; role: string };
  const recentOrders = (data.recentOrders ?? []) as Array<Record<string, unknown>>;
  const recentBookings = (data.recentBookings ?? []) as Array<Record<string, unknown>>;
  const proposals = (data.proposals ?? []) as Array<Record<string, unknown>>;
  const units = (data.units ?? []) as Array<Record<string, unknown>>;
  const auditLogs = (data.auditLogs ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="admin-shell" dir="rtl">
      <aside className="admin-sidebar">
        <div className="flex items-center gap-2 mb-4" style={{ paddingInline: 6 }}>
          <BrandEmblem size={32} />
          <div>
            <div className="font-bold text-sm" style={{ color: "var(--ivory)" }}>إدارة إيهاب جولد</div>
            <div className="text-xs" style={{ color: "var(--champagne)" }}>{user.role}</div>
          </div>
        </div>

        <button type="button" className={`admin-nav-link ${tab === "overview" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => setTab("overview")}><LayoutDashboard size={16} /> نظرة عامة</button>
        <button type="button" className={`admin-nav-link ${tab === "prices" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => setTab("prices")}><TrendingUp size={16} /> التسعير والاعتماد</button>
        <button type="button" className={`admin-nav-link ${tab === "bookings" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => setTab("bookings")}><Calendar size={16} /> الحجوزات وPOS</button>
        <button type="button" className={`admin-nav-link ${tab === "orders" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => setTab("orders")}><Package size={16} /> الطلبات والمدفوعات</button>
        <button type="button" className={`admin-nav-link ${tab === "products" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => { setTab("products"); loadProducts(); }}><Package size={16} /> المنتجات</button>
        <button type="button" className={`admin-nav-link ${tab === "inventory" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => { setTab("inventory"); loadProducts(); }}><Boxes size={16} /> المخزون والوحدات</button>
        <button type="button" className={`admin-nav-link ${tab === "settings" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => { setTab("settings"); loadSettings(); }}><FileText size={16} /> إعدادات الموقع</button>
        <button type="button" className={`admin-nav-link ${tab === "audit" ? "active" : ""}`} style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={() => setTab("audit")}><FileText size={16} /> سجل التدقيق والصحة</button>

        <hr className="divider" style={{ borderColor: "rgba(255,255,255,0.1)", marginBlock: 12 }} />
        <Link href="/eg/ar" className="admin-nav-link">العودة للمتجر</Link>
        <button type="button" className="admin-nav-link" style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start" }} onClick={resetDemo}><RefreshCw size={15} /> إعادة ضبط العرض</button>
        <button type="button" className="admin-nav-link" style={{ background: "none", border: "none", cursor: "pointer", textAlign: "start", color: "#F2999E" }} onClick={logout}><LogOut size={15} /> خروج</button>
      </aside>

      <main className="admin-main">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <div>
            <h1 style={{ fontSize: "1.6rem", margin: 0 }}>لوحة العمليات — فرع السيوف</h1>
            <span className="text-xs text-muted">المستخدم: {user.full_name} ({user.role}) • بيئة تجريبية</span>
          </div>
          <span className={`badge ${paused ? "badge-burgundy" : "badge-emerald"}`}>
            {paused ? "التسعير متوقف مؤقتًا" : `عيار 21 نشط: ${formatMoney(Number(rate.sell_21_minor), "ar")}/جم`}
          </span>
        </div>

        {msg && <div className="callout callout-success mb-4"><CheckCircle2 size={18} />{msg}</div>}
        {err && <div className="callout callout-error mb-4"><ShieldAlert size={18} />{err}</div>}

        {tab === "overview" && (
          <div className="kpi-grid mb-6">
            <div className="panel"><div className="text-xs text-muted">صافي المبيعات المحصّلة</div><div className="tabular font-bold text-lg mt-1">{formatMoney(kpis.netSalesMinor, "ar")}</div></div>
            <div className="panel"><div className="text-xs text-muted">إجمالي الطلبات / المعلقة</div><div className="tabular font-bold text-lg mt-1">{kpis.ordersCount} / {kpis.pendingOrders}</div></div>
            <div className="panel"><div className="text-xs text-muted">الحجوزات النشطة / المحولة لبيع</div><div className="tabular font-bold text-lg mt-1">{kpis.bookingsCount} / {kpis.convertedBookings}</div></div>
            <div className="panel"><div className="text-xs text-muted">التصاميم / الوحدات المتاحة</div><div className="tabular font-bold text-lg mt-1">{kpis.productsCount} / {kpis.availableUnits}</div></div>
          </div>
        )}

        {(tab === "overview" || tab === "prices") && (
          <div className="panel mb-6">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
              <h2 style={{ fontSize: "1.2rem", margin: 0 }}>إدارة التسعير (فصل الإدخال عن الاعتماد Maker-Checker)</h2>
              <button
                type="button"
                className={`btn btn-sm ${paused ? "btn-success" : "btn-danger"}`}
                onClick={() => togglePause(!paused)}
              >
                {paused ? <><PlayCircle size={15} /> استئناف التسعير</> : <><PauseCircle size={15} /> إيقاف التسعير مؤقتًا</>}
              </button>
            </div>

            <form onSubmit={proposeRate} className="flex gap-3 flex-wrap items-center mb-4">
              <input className="input tabular" style={{ width: 160 }} type="number" value={new21Rate} onChange={(e) => setNew21Rate(e.target.value)} />
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب التعديل" />
              <button type="submit" className="btn btn-dark btn-sm">إرسال اقتراح سعر 21K</button>
            </form>

            {proposals.length > 0 && (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead><tr><th>السعر المقترح 21K</th><th>السبب</th><th>الحالة</th><th>إجراء</th></tr></thead>
                  <tbody>
                    {proposals.map((p) => (
                      <tr key={String(p.id)}>
                        <td className="tabular font-bold">{formatMoney(Number(p.sell_21_minor), "ar")}</td>
                        <td className="text-sm">{String(p.reason)}</td>
                        <td><span className={`badge ${p.status === "approved" ? "badge-emerald" : "badge-amber"}`}>{String(p.status)}</span></td>
                        <td>
                          {p.status === "pending" && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => approveRate(String(p.id))}>اعتماد وتفعيل (Admin)</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {(tab === "overview" || tab === "bookings") && (
          <div className="panel mb-6">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>تقويم الحجوزات وتحويل الحجز لنقطة بيع (POS)</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>رقم الحجز</th><th>العميل</th><th>الموعد</th><th>الخدمة</th><th>العربون</th><th>الحالة</th><th>إجراءات</th></tr></thead>
                <tbody>
                  {recentBookings.map((b) => (
                    <tr key={String(b.id)}>
                      <td className="tabular font-bold">{String(b.booking_number)}</td>
                      <td>{String(b.contact_name)}<div className="text-xs text-muted">{String(b.contact_phone)}</div></td>
                      <td className="tabular text-xs">{String(b.slot_date)} • {String(b.slot_time)}</td>
                      <td>{String(b.service_type)}</td>
                      <td className="tabular">{Number(b.deposit_minor) > 0 ? `${formatMoney(Number(b.deposit_minor), "ar")} (${b.deposit_status})` : "—"}</td>
                      <td><span className="badge badge-gold">{String(b.status)}</span></td>
                      <td>
                        <div className="flex gap-2">
                          {b.status === "confirmed" && (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => bookingAction(String(b.id), "check_in")}>حضور</button>
                          )}
                          {!b.converted_order_id && b.status !== "cancelled" && (
                            <button type="button" className="btn btn-dark btn-sm" onClick={() => bookingAction(String(b.id), "convert_to_order")}>تحويل لبيع POS</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "orders" && (
          <div className="panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>الطلبات والمدفوعات والفواتير الثابتة</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>الطلب</th><th>القناة</th><th>العميل</th><th>حالة الدفع</th><th>الإجمالي</th><th>العربون المطبق</th><th>الفاتورة</th><th>حالة الطلب</th></tr></thead>
                <tbody>
                  {recentOrders.map((o) => (
                    <tr key={String(o.id)}>
                      <td className="tabular font-bold">{String(o.order_number)}</td>
                      <td><span className="badge badge-neutral">{String(o.source_channel)}</span></td>
                      <td>{String(o.contact_name)}</td>
                      <td><span className={`badge ${o.payment_status === "captured" ? "badge-emerald" : o.payment_status === "needs_review" ? "badge-burgundy" : "badge-amber"}`}>{String(o.payment_status)}</span></td>
                      <td className="tabular font-bold">{formatMoney(Number(o.total_minor), "ar")}</td>
                      <td className="tabular">{formatMoney(Number(o.deposit_applied_minor), "ar")}</td>
                      <td className="tabular text-xs">{String(o.invoice_number ?? "—")}</td>
                      <td>
                        <select className="input" style={{ width: 150 }} value={String(o.status)} onChange={(e) => changeOrderStatus(String(o.id), e.target.value)} aria-label="حالة الطلب">
                          {["awaiting_payment", "confirmed", "preparing", "ready_for_pickup", "shipped", "delivered", "cancelled"].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "products" && (
          <div className="panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>إدارة المنتجات والمخزون</h2>
            <form onSubmit={createProduct} className="flex gap-3 flex-wrap items-end mb-5">
              <div className="field"><label className="field-label" htmlFor="prod-name-ar">الاسم بالعربي</label><input id="prod-name-ar" className="input" value={prodForm.nameAr} onChange={(e) => setProdForm({ ...prodForm, nameAr: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-name-en">Name (EN)</label><input id="prod-name-en" className="input" dir="ltr" value={prodForm.nameEn} onChange={(e) => setProdForm({ ...prodForm, nameEn: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-cat">الفئة</label><input id="prod-cat" className="input" dir="ltr" value={prodForm.categorySlug} onChange={(e) => setProdForm({ ...prodForm, categorySlug: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-karat">العيار</label><select id="prod-karat" className="input" value={prodForm.karat} onChange={(e) => setProdForm({ ...prodForm, karat: Number(e.target.value) })}>{[14, 18, 21, 22, 24].map((k) => <option key={k} value={k}>{k}K</option>)}</select></div>
              <div className="field"><label className="field-label" htmlFor="prod-weight">الوزن (جرام)</label><input id="prod-weight" className="input tabular" type="number" step="0.001" min="0.1" value={prodForm.weightGrams} onChange={(e) => setProdForm({ ...prodForm, weightGrams: Number(e.target.value) })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-work">المصنعية/جرام (ج.م)</label><input id="prod-work" className="input tabular" type="number" min="0" value={prodForm.workmanshipEgpPerGram} onChange={(e) => setProdForm({ ...prodForm, workmanshipEgpPerGram: Number(e.target.value) })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-qty">الكمية</label><input id="prod-qty" className="input tabular" type="number" min="1" value={prodForm.quantity} onChange={(e) => setProdForm({ ...prodForm, quantity: Number(e.target.value) })} required /></div>
              <div className="field" style={{ flex: 1, minWidth: 220 }}><label className="field-label" htmlFor="prod-img">رابط الصورة</label><input id="prod-img" className="input" dir="ltr" value={prodForm.imageUrl} onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="prod-img-file">رفع صورة (Blob)</label><input id="prod-img-file" className="input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(e) => uploadImage(e.target.files?.[0], (url) => setProdForm((f) => ({ ...f, imageUrl: url })))} /></div>
              <button type="submit" className="btn btn-dark btn-sm">إضافة منتج</button>
            </form>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>المنتج</th><th>الفئة</th><th>العيار</th><th>متاح</th><th>الحالة</th><th>إجراءات</th></tr></thead>
                <tbody>
                  {products.map((pr) => (
                    <tr key={String(pr.id)}>
                      <td>{String(pr.name_ar)}<div className="text-xs text-muted" dir="ltr">{String(pr.slug)}</div></td>
                      <td>{String(pr.category_slug)}</td>
                      <td>{String(pr.karat)}K</td>
                      <td className="tabular">{String(pr.available_units)}</td>
                      <td><span className={`badge ${pr.status === "active" ? "badge-emerald" : "badge-neutral"}`}>{String(pr.status)}</span></td>
                      <td>
                        <div className="flex gap-2">
                          <button type="button" className="btn btn-dark btn-sm" onClick={() => selectProduct(pr)}>تعديل</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => patchProduct(String(pr.id), { status: pr.status === "active" ? "archived" : "active" })}>{pr.status === "active" ? "أرشفة" : "تفعيل"}</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => deleteProduct(String(pr.id))}>حذف</button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => patchProduct(String(pr.id), { featured: !pr.featured })}>{pr.featured ? "إلغاء التمييز" : "تمييز"}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "products" && selectedId && (
          <div className="panel mt-6">
            <h2 style={{ fontSize: "1.15rem", marginBottom: 12 }}>تعديل المنتج والمصنعية والمتغيرات</h2>
            <form onSubmit={saveEdit} className="flex gap-3 flex-wrap items-end mb-5">
              <div className="field"><label className="field-label" htmlFor="edit-name-ar">الاسم بالعربي</label><input id="edit-name-ar" className="input" value={editForm.nameAr} onChange={(e) => setEditForm({ ...editForm, nameAr: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="edit-name-en">Name (EN)</label><input id="edit-name-en" className="input" dir="ltr" value={editForm.nameEn} onChange={(e) => setEditForm({ ...editForm, nameEn: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="edit-cat">الفئة</label><select id="edit-cat" className="input" value={editForm.categorySlug} onChange={(e) => setEditForm({ ...editForm, categorySlug: e.target.value })}>{categories.map((c) => <option key={String(c.slug)} value={String(c.slug)}>{String(c.name_ar)} ({String(c.slug)})</option>)}</select></div>
              <div className="field"><label className="field-label" htmlFor="edit-karat">العيار</label><select id="edit-karat" className="input" value={editForm.karat} onChange={(e) => setEditForm({ ...editForm, karat: Number(e.target.value) })}>{[14, 18, 21, 22, 24].map((k) => <option key={k} value={k}>{k}K</option>)}</select></div>
              <div className="field"><label className="field-label" htmlFor="edit-work">المصنعية/جرام (ج.م)</label><input id="edit-work" className="input tabular" type="number" min="0" step="0.01" value={editForm.workmanshipEgpPerGram} onChange={(e) => setEditForm({ ...editForm, workmanshipEgpPerGram: Number(e.target.value) })} required /></div>
              <div className="field"><label className="field-label" htmlFor="edit-status">الحالة</label><select id="edit-status" className="input" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}><option value="active">نشط</option><option value="draft">مسودة</option><option value="archived">مؤرشف</option></select></div>
              <div className="field" style={{ flex: 1, minWidth: 220 }}><label className="field-label" htmlFor="edit-img">رابط الصورة</label><input id="edit-img" className="input" dir="ltr" value={editForm.imageUrl} onChange={(e) => setEditForm({ ...editForm, imageUrl: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="edit-img-file">رفع صورة جديدة (Blob)</label><input id="edit-img-file" className="input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(e) => uploadImage(e.target.files?.[0], (url) => setEditForm((f) => ({ ...f, imageUrl: url })))} /></div>
              {editForm.imageUrl ? <img src={editForm.imageUrl} alt="صورة المنتج" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 10 }} /> : null}
              <button type="submit" className="btn btn-dark btn-sm">حفظ التعديلات</button>
            </form>

            <h3 style={{ fontSize: "1rem", marginBottom: 8 }}>متغيرات المنتج والمخزون المتاح</h3>
            <div className="data-table-wrap mb-4">
              <table className="data-table">
                <thead><tr><th>المتغير</th><th>SKU</th><th>العيار</th><th>الوزن</th><th>المقاس</th><th>متاح</th><th>كمية جديدة</th><th>إجراءات</th></tr></thead>
                <tbody>
                  {variants.filter((v) => String(v.product_id) === selectedId).map((v) => (
                    <tr key={String(v.id)}>
                      <td>{String(v.label_ar)}</td>
                      <td className="text-xs" dir="ltr">{String(v.sku)}</td>
                      <td>{String(v.karat)}K</td>
                      <td className="tabular">{formatGrams(Number(v.gross_micro_grams), "ar")}</td>
                      <td className="tabular">{v.size_value ? String(v.size_value) : "—"}</td>
                      <td className="tabular font-bold">{String(v.available_quantity ?? 0)}</td>
                      <td><input className="input tabular" style={{ width: 90 }} type="number" min="0" aria-label="الكمية المتاحة" value={variantQty[String(v.id)] ?? String(v.available_quantity ?? 0)} onChange={(e) => setVariantQty({ ...variantQty, [String(v.id)]: e.target.value })} /></td>
                      <td><div className="flex gap-2"><button type="button" className="btn btn-dark btn-sm" onClick={() => saveVariantQty(String(v.id))}>حفظ المخزون</button><button type="button" className="btn btn-outline btn-sm" onClick={() => deleteVariant(String(v.id))}>حذف المتغير</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form onSubmit={createVariant} className="flex gap-3 flex-wrap items-end">
              <div className="field"><label className="field-label" htmlFor="var-label-ar">اسم المتغير بالعربي</label><input id="var-label-ar" className="input" value={variantForm.labelAr} onChange={(e) => setVariantForm({ ...variantForm, labelAr: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="var-label-en">Variant (EN)</label><input id="var-label-en" className="input" dir="ltr" value={variantForm.labelEn} onChange={(e) => setVariantForm({ ...variantForm, labelEn: e.target.value })} required /></div>
              <div className="field"><label className="field-label" htmlFor="var-weight">الوزن (جرام)</label><input id="var-weight" className="input tabular" type="number" step="0.001" min="0.1" value={variantForm.weightGrams} onChange={(e) => setVariantForm({ ...variantForm, weightGrams: Number(e.target.value) })} required /></div>
              <div className="field"><label className="field-label" htmlFor="var-size">المقاس (اختياري)</label><input id="var-size" className="input tabular" type="number" step="0.5" value={variantForm.sizeValue} onChange={(e) => setVariantForm({ ...variantForm, sizeValue: e.target.value })} /></div>
              <div className="field"><label className="field-label" htmlFor="var-qty">الكمية</label><input id="var-qty" className="input tabular" type="number" min="0" value={variantForm.quantity} onChange={(e) => setVariantForm({ ...variantForm, quantity: Number(e.target.value) })} required /></div>
              <button type="submit" className="btn btn-dark btn-sm">إضافة متغير</button>
            </form>
          </div>
        )}

        {tab === "settings" && (
          <div className="panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>إعدادات الموقع الآمنة</h2>
            <p className="text-sm text-muted mb-4">قيم تشغيلية وعامة فقط، محفوظة في Neon. المبالغ بالقروش، والمدد بالثواني. لا مفاتيح دفع أو أسرار هنا.</p>
            <form onSubmit={saveSettings} className="flex gap-3 flex-wrap items-end">
              {Object.entries(siteSettings).map(([key, value]) => (
                <div className="field" key={key} style={{ minWidth: 220 }}>
                  <label className="field-label" htmlFor={`setting-${key}`}>{key}</label>
                  <input id={`setting-${key}`} className="input" dir={key.endsWith("_ar") ? "rtl" : "ltr"} value={value} onChange={(e) => setSiteSettings({ ...siteSettings, [key]: e.target.value })} />
                </div>
              ))}
              <button type="submit" className="btn btn-dark btn-sm">حفظ الإعدادات</button>
            </form>
          </div>
        )}

        {tab === "inventory" && (
          <div className="panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>الوحدات الفيزيائية والمخزون الموحد</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>كود الوحدة</th><th>المنتج</th><th>العيار</th><th>الوزن</th><th>الفرع</th><th>الحالة</th><th>الكمية</th><th>تعديل الكمية</th></tr></thead>
                <tbody>
                  {(adminUnits.length ? adminUnits : units).map((u) => (
                    <tr key={String(u.id)}>
                      <td className="tabular text-xs font-bold">{String(u.unit_code)}</td>
                      <td>{String(u.product_ar)}</td>
                      <td>{String(u.karat)}K</td>
                      <td className="tabular">{formatGrams(Number(u.gross_micro_grams), "ar")}</td>
                      <td className="text-xs">{String(u.branch_ar)}</td>
                      <td><span className={`badge ${u.status === "available" ? "badge-emerald" : u.status === "sold" ? "badge-neutral" : "badge-amber"}`}>{String(u.status)}</span></td>
                      <td className="tabular">{String(u.quantity)}</td>
                      <td><div className="flex gap-2"><input className="input tabular" style={{ width: 80 }} type="number" min="0" aria-label="كمية الوحدة" value={unitQty[String(u.id)] ?? String(u.quantity)} onChange={(e) => setUnitQty({ ...unitQty, [String(u.id)]: e.target.value })} /><button type="button" className="btn btn-dark btn-sm" onClick={() => saveUnitQty(String(u.id))}>حفظ</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div className="panel">
            <h2 style={{ fontSize: "1.2rem", marginBottom: 12 }}>سجل التدقيق والصحة التشغيلية (Outbox Pending: {kpis.outboxCount})</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>الوقت</th><th>الدور</th><th>الإجراء</th><th>الكيان</th><th>السبب</th></tr></thead>
                <tbody>
                  {auditLogs.map((a) => (
                    <tr key={String(a.id)}>
                      <td className="text-xs">{formatMarketTime(String(a.created_at), "ar")}</td>
                      <td><span className="badge badge-neutral">{String(a.actor_role ?? "system")}</span></td>
                      <td className="font-bold text-xs">{String(a.action)}</td>
                      <td className="text-xs">{String(a.entity_type)} {a.entity_id ? `(${String(a.entity_id).slice(0, 12)})` : ""}</td>
                      <td className="text-xs">{String(a.reason ?? "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
