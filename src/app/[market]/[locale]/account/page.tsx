"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { User, LogOut, Package, Calendar, Sparkles } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";

export default function AccountPage({ params }: { params: Promise<{ market: string; locale: string }> }) {
  const [mCode, setMCode] = useState<MarketCode>("eg");
  const [locale, setLocale] = useState<Locale>("ar");
  const [user, setUser] = useState<{ id: string; full_name: string; email: string; role: string } | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [sets, setSets] = useState<Array<Record<string, unknown>>>([]);

  // Auth form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authErr, setAuthErr] = useState<string | null>(null);

  useEffect(() => {
    params.then((p) => {
      setMCode(p.market === "sa" ? "sa" : "eg");
      setLocale(p.locale === "en" ? "en" : "ar");
    });
  }, [params]);

  const loadAll = async () => {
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
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/v1/auth/me").then((r) => r.json()),
      fetch("/api/v1/orders").then((r) => r.json()),
      fetch("/api/v1/bookings").then((r) => r.json()),
      fetch("/api/v1/bridal/sets").then((r) => r.json()),
    ]).then(([me, o, b, s]) => {
      if (cancelled) return;
      setUser(me.user ?? null);
      setOrders(o.orders ?? []);
      setBookings(b.bookings ?? []);
      setSets(s.sets ?? []);
    });
    return () => { cancelled = true; };
  }, []);

  const isAr = locale === "ar";
  const base = `/${mCode}/${locale}`;

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const j = await res.json();
    if (!res.ok) setAuthErr(j.messageAr || "بيانات الدخول غير صحيحة.");
    else loadAll();
  };

  const logout = async () => {
    await fetch("/api/v1/auth/me", { method: "POST" });
    loadAll();
  };

  return (
    <div className="container section-tight">
      <div className="section-header">
        <div>
          <span className="eyebrow">{isAr ? "حسابي وما بعد البيع" : "My Account"}</span>
          <h1 className="section-title">
            {user ? (isAr ? `أهلًا، ${user.full_name}` : `Welcome, ${user.full_name}`) : (isAr ? "سجل طلباتك وحجوزاتك وشبكتك" : "Orders, Bookings & Saved Suites")}
          </h1>
        </div>
        {user && (
          <div className="flex gap-2">
            {user.role !== "customer" && <Link href="/admin" className="btn btn-dark btn-sm">{isAr ? "لوحة الإدارة" : "Admin Console"}</Link>}
            <button type="button" className="btn btn-outline btn-sm" onClick={logout}>
              <LogOut size={14} /> {isAr ? "تسجيل الخروج" : "Sign Out"}
            </button>
          </div>
        )}
      </div>

      {!user && (
        <div className="panel mb-6" style={{ maxWidth: 460 }}>
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem" }}><User size={18} /> {isAr ? "تسجيل الدخول (اختياري لعرض طلبات الضيف)" : "Sign In"}</h2>
          {authErr && <div className="callout callout-error text-sm mb-3">{authErr}</div>}
          <form onSubmit={login} className="flex-col gap-3">
            <input className="input" dir="ltr" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@ehabgold.demo" />
            <input className="input" dir="ltr" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <button type="submit" className="btn btn-dark">{isAr ? "دخول" : "Sign In"}</button>
          </form>
          <p className="text-xs text-muted mt-3">
            {isAr ? "حسابات العرض المحلية محفوظة في data/demo-credentials.txt بدون نشر كلمات مرور ثابتة داخل الواجهة." : "Local demo credentials are generated in data/demo-credentials.txt."}
          </p>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
        {/* Orders */}
        <div className="panel">
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
            <Package size={18} color="#79531D" /> {isAr ? `طلباتي (${orders.length})` : `Orders (${orders.length})`}
          </h2>
          {orders.length === 0 ? (
            <p className="text-sm text-muted">{isAr ? "لا توجد طلبات مسجلة بهذه الجلسة بعد." : "No orders in this session yet."}</p>
          ) : (
            <div className="flex-col gap-2">
              {orders.map((o) => (
                <Link href={`${base}/orders/${o.id}/confirmation`} key={String(o.id)} className="panel-ivory flex justify-between items-center text-sm" style={{ padding: 12 }}>
                  <div>
                    <div className="font-bold tabular">{String(o.order_number)}</div>
                    <span className="badge badge-gold">{String(o.payment_status)}</span>
                  </div>
                  <bdi className="tabular font-bold">{formatMoney(Number(o.total_minor), locale)}</bdi>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Bookings */}
        <div className="panel">
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
            <Calendar size={18} color="#79531D" /> {isAr ? `مواعيدي (${bookings.length})` : `Bookings (${bookings.length})`}
          </h2>
          {bookings.length === 0 ? (
            <p className="text-sm text-muted">{isAr ? "لا توجد حجوزات مواعيد بعد." : "No showroom bookings yet."}</p>
          ) : (
            <div className="flex-col gap-2">
              {bookings.map((b) => (
                <div key={String(b.id)} className="panel-ivory text-sm" style={{ padding: 12 }}>
                  <div className="flex justify-between font-bold">
                    <bdi className="tabular">{String(b.booking_number)}</bdi>
                    <span className="badge badge-emerald">{String(b.status)}</span>
                  </div>
                  <div className="text-xs text-muted mt-1">{String(b.slot_date)} • {String(b.slot_time)} • {String(b.service_type)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Saved Bridal Sets */}
        <div className="panel">
          <h2 className="flex items-center gap-2" style={{ fontSize: "1.15rem", marginBottom: 12 }}>
            <Sparkles size={18} color="#79531D" /> {isAr ? `تشكيلات الشبكة المحفوظة (${sets.length})` : `Saved Suites (${sets.length})`}
          </h2>
          {sets.length === 0 ? (
            <p className="text-sm text-muted">{isAr ? "لم تحفظي تشكيلة شبكة بعد." : "No saved bridal suites yet."}</p>
          ) : (
            <div className="flex-col gap-2">
              {sets.map((s) => (
                <div key={String(s.id)} className="panel-ivory text-sm" style={{ padding: 12 }}>
                  <div className="font-bold">{String(s.title)}</div>
                  <div className="text-xs text-muted mt-1">
                    {isAr ? "الميزانية:" : "Budget:"} <bdi className="tabular">{formatMoney(Number(s.budget_minor), locale)}</bdi>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
