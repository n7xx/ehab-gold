"use client";

import React, { useState } from "react";
import { ProductImage as Image } from "./ProductImage";
import Link from "next/link";
import { Heart, Lock, AlertCircle } from "lucide-react";
import { formatMoney, type Locale, type MarketCode } from "@/lib/format";
import { isIllustrativeImage } from "./ProductCard";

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
          variantLabelAr?: string | null;
          variantLabelEn?: string | null;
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
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [votingId, setVotingId] = useState<string | null>(null);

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
    if (votedIds[itemId] || votingId) return;
    setVotingId(itemId);
    setVoteError(null);
    try {
      const res = await fetch(`/api/v1/share/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, voterName: voterName.trim() || (isAr ? "فرد من العيلة" : "Family Guest") }),
      });
      if (res.ok) {
        setVotedIds((p) => ({ ...p, [itemId]: true }));
        setVoteCounts((p) => ({ ...p, [itemId]: (p[itemId] ?? view.items.find((i) => i.productId === itemId)?.voteCount ?? 0) + 1 }));
        setMsg(isAr ? "تم تسجيل تصويتك بنجاح!" : "Your favorite vote was recorded!");
      } else {
        setVoteError(isAr
          ? "تعذر تسجيل التصويت. ممكن الرابط انتهى أو التصويت متوقف. اختيارك لسه ظاهر هنا، جرّب تاني أو اطلب رابطًا جديدًا من صاحبة الشبكة."
          : "Your vote could not be recorded. The link may have expired or voting is off. Try again or ask the suite owner for a new link.");
      }
    } catch {
      setVoteError(isAr ? "الاتصال اتقطع قبل تسجيل التصويت. جرّب تاني لما الاتصال يرجع." : "Connection dropped before your vote was recorded. Retry when it returns.");
    } finally {
      setVotingId(null);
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
          <p className="text-sm text-secondary">
            {view.allowVoting
              ? isAr ? "عرض وتصويت فقط — لا يمكنك تعديل تشكيلة صاحبة الشبكة." : "Read and vote only — you cannot edit the owner's suite."
              : isAr ? "عرض فقط — التصويت متوقف في هذا الرابط." : "Read only — voting is off for this link."}
            {" • "}
            {isAr ? "ينتهي الرابط في " : "Link expires "}
            <bdi>{new Date(view.expiresAt).toLocaleString(isAr ? "ar-EG" : "en-GB", { timeZone: "Africa/Cairo" })}</bdi>
            {isAr ? " بتوقيت القاهرة" : " Cairo time"}
            {!view.hidePrices && typeof view.budgetMinor === "number" && (
              <>{" • "}{isAr ? "الميزانية: " : "Budget: "}<bdi className="tabular">{formatMoney(view.budgetMinor, locale)}</bdi></>
            )}
          </p>
        </div>
        {view.allowVoting && (
          <div className="field" style={{ minWidth: 220 }}>
            <label className="field-label text-xs">{isAr ? "اسمك للتصويت (اختياري)" : "Your name (optional)"}</label>
            <input className="input" value={voterName} onChange={(e) => setVoterName(e.target.value)} placeholder={isAr ? "مثال: ماما / سارة" : "e.g. Mom / Sarah"} />
          </div>
        )}
      </div>

      {msg && <div className="callout callout-success mb-4" role="status">{msg}</div>}
      {voteError && <div className="callout callout-error mb-4" role="alert">{voteError}</div>}

      <div className="product-grid">
        {view.items.map((it) => (
          <article key={it.productId} className="product-card">
            <div className="product-media">
              <Image src={it.imageUrl}
                alt={isIllustrativeImage(it.imageUrl)
                  ? isAr ? `صورة توضيحية: ${it.nameAr}` : `Illustrative photo: ${it.nameEn}`
                  : isAr ? it.nameAr : it.nameEn}
                width={800} height={1000} sizes="(max-width: 768px) 100vw, 50vw" />
              {isIllustrativeImage(it.imageUrl) && (
                <span className="badge badge-illustrative product-illustrative">
                  {isAr ? "صورة توضيحية" : "Illustrative photo"}
                </span>
              )}
            </div>
            <div className="product-body">
              <span className="text-xs text-muted">
                {it.karat}K
                {(isAr ? it.variantLabelAr : it.variantLabelEn) ? ` • ${isAr ? it.variantLabelAr : it.variantLabelEn}` : ""}
              </span>
              <div className="product-title">{isAr ? it.nameAr : it.nameEn}</div>
              {!view.hidePrices && typeof it.priceMinor === "number" && (
                <div className="product-price tabular">{formatMoney(it.priceMinor, locale)}</div>
              )}
              {view.allowVoting && (
                <button
                  type="button"
                  className={`btn btn-sm mt-2 ${votedIds[it.productId] ? "btn-dark" : "btn-outline"}`}
                  disabled={Boolean(votedIds[it.productId]) || votingId === it.productId}
                  aria-pressed={Boolean(votedIds[it.productId])}
                  aria-label={isAr ? `تصويت لصالح ${it.nameAr}` : `Vote for ${it.nameEn}`}
                  style={{ minHeight: 44 }}
                  onClick={() => vote(it.productId)}
                >
                  <Heart size={14} fill={votedIds[it.productId] ? "currentColor" : "none"} />
                  {votedIds[it.productId]
                    ? isAr ? "تم التصويت" : "Voted"
                    : isAr ? `رشّحي القطعة (${voteCounts[it.productId] ?? it.voteCount})` : `Vote Favorite (${voteCounts[it.productId] ?? it.voteCount})`}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
