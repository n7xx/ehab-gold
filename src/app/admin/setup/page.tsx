"use client";
import { useState } from "react";
export default function AdminSetupPage() {
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [msg, setMsg] = useState("");
  async function submit() {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    const r = await fetch("/api/v1/admin/setup", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "complete", token, password: pw, confirmPassword: pw2 }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setMsg("تم إعداد حساب الأدمن. جار التحويل للوحة الإدارة."); window.location.href = "/admin"; }
    else setMsg(j.messageAr ?? "الرابط غير صالح أو منتهي.");
  }
  return (<main dir="rtl" style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
    <h1>إعداد حساب الأدمن</h1><p>اسم المستخدم: ehabgold_admin. الرابط لمرة واحدة وينتهي بعد 30 دقيقة.</p>
    <label>كلمة السر الجديدة<input type="password" value={pw} onChange={e=>setPw(e.target.value)} autoComplete="new-password" style={{display:"block",width:"100%",margin:"8px 0 16px",padding:12}} /></label>
    <label>تأكيد كلمة السر<input type="password" value={pw2} onChange={e=>setPw2(e.target.value)} autoComplete="new-password" style={{display:"block",width:"100%",margin:"8px 0 16px",padding:12}} /></label>
    <button onClick={submit} style={{padding:"12px 24px"}}>حفظ والدخول للوحة الإدارة</button>
    {msg && <p role="status">{msg}</p>}
  </main>);
}
