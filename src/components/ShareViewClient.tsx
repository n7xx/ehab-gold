"use client";

import React, { useState } from "react";
import { ProductImage as Image } from "./ProductImage";
import Link from "next/link";
import { Heart, Lock, AlertCircle } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";

export function ShareViewClient({
  token,
  view,
  marketCode,
  locale,
}: {
  token: string;
  view:
    | { status: "revoked" | "expired" | "not_found" }
    | {
        status: "ok";
        title: string;
        hidePrices: boolean;
        allowVoting: boolean;
        expiresAt: string;
        budgetMinor?: number;
        items: Array<{
          productId: string;
          slug: string;
          nameAr: string;
          nameEn: string;
          imageUrl: string;
          karat: number;
          priceMinor?: number | null;
          voteCount: number;
        }>;
      };
  marketCode: MarketCode;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const base = `/${marketCode}/${locale}`;
  const [voterName, setVoterName] = useState("");
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);

  if (view.status !== "ok") {
    return (
      <div className="container section" style={{ maxWidth: 640, textAlign: "center" }}>
        <div className="panel">
          <AlertCircle size={36} color="#982F37" style={{ margin: "0 auto 12px" }} />
          <h1 style={{ fontSize: "1.6rem" }}>
            {view.status === "revoked"
              ? isAr ? "تم إلغاء رابط المشاركة" : "Share Link Revoked"
              : view.status === "expired"
              ? isAr ? "انتهت صلاحية هذا الرابط" : "Share Link Expired"
              : isAr ? "الرابط غير موجود" : "Link Not Found"}
          </h1>
          <p className="text-secondary text-sm">
            {isAr
              ? "نسخة المالك الأصلية لا تزال محفوظة. لا يمكن عرض التشكيلة عبر هذا الرابط."
              : "The owner's original copy remains safely stored. This link is no longer active."}
          </p>
          <Link href={`${base}/bridal/builder`} className="btn btn-dark mt-2">
            {isAr ? "كوّني شبكتك الخاصة" : "Build Your Own Suite"}
          </Link>
        </div>
      </div>
    );
  }

  const vote = async (itemId: string) => {
    const res = await fetch(`/api/v1/share/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, voterName: voterName.trim() || (isAr ? "فرد من العيلة" : "Family Guest") }),
    });
    if (res.ok) {
      setVotedIds((p) => ({ ...p, [itemId]: true }));
      setMsg(isAr ? "تم تسجيل تصويتك بنجاح!" : "Your favorite vote was recorded!");
    }
  };

  return (
    <div className="container section-tight">
      <div className="panel-ivory mb-6 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <span className="badge badge-emerald mb-2">
            <Lock size={12} />
            {view.hidePrices
              ? isAr ? "وضع الخصوصية: الأسعار والميزانية مخفية من الخادم" : "Privacy Mode: Prices & Budget Stripped Server-Side"
              : isAr ? "مشاركة مع عرض الأسعار" : "Shared with Prices"}
          </span>
          <h1 className="section-title">{view.title}</h1>
        </div>
        {view.allowVoting && (
          <div className="field" style={{ minWidth: 220 }}>
            <label className="field-label text-xs">{isAr ? "اسمك للتصويت (اختياري)" : "Your name (optional)"}</label>
            <input className="input" value={voterName} onChange={(e) => setVoterName(e.target.value)} placeholder={isAr ? "مثال: ماما / سارة" : "e.g. Mom / Sarah"} />
          </div>
        )}
      </div>

      {msg && <div className="callout callout-success mb-4">{msg}</div>}

      <div className="product-grid">
        {view.items.map((it) => (
          <article key={it.productId} className="product-card">
            <div className="product-media">
              <Image src={it.imageUrl} alt={isAr ? it.nameAr : it.nameEn}  width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
            </div>
            <div className="product-body">
              <span className="text-xs text-muted">{it.karat}K</span>
              <div className="product-title">{isAr ? it.nameAr : it.nameEn}</div>
              {!view.hidePrices && typeof it.priceMinor === "number" && (
                <div className="product-price tabular">{formatMoney(it.priceMinor, locale)}</div>
              )}
              {view.allowVoting && (
                <button
                  type="button"
                  className={`btn btn-sm mt-2 ${votedIds[it.productId] ? "btn-dark" : "btn-outline"}`}
                  onClick={() => vote(it.productId)}
                >
                  <Heart size={14} fill={votedIds[it.productId] ? "currentColor" : "none"} />
                  {votedIds[it.productId]
                    ? isAr ? "تم التصويت" : "Voted"
                    : isAr ? `رشّحي القطعة (${it.voteCount})` : `Vote Favorite (${it.voteCount})`}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
