import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, toPlainList, withTx } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { createAtomicHold, createQuoteForLines } from "@/lib/store-service";
import type { QuoteCalculation } from "@/lib/pricing";
import { stripSecrets } from "@/lib/security";
import { durableMutation, durableRead, flushPostgresNow } from "@/lib/pg-sync";
import { appBaseUrl } from "@/lib/email/smtp-config";
import { deliverEmail, enqueueEmail } from "@/lib/email/outbox";
import { normalizeEmailLocale } from "@/lib/email/templates";
import { formatMoney } from "@/lib/format";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";

const CreateOrderSchema = z.object({
  quoteId: z.string().optional(),
  idempotencyKey: z.string().min(6).max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        variantId: z.string(),
        unitId: z.string().nullable().optional(),
        quantity: z.number().int().min(1).max(50).default(1),
        options: z.record(z.string(), z.unknown()).nullable().optional(),
      })
    )
    .optional(),
  couponCode: z.string().nullable().optional(),
  fulfillmentMethod: z.enum(["delivery", "pickup"]),
  governorate: z.string().optional(),
  shippingAddress: z.record(z.string(), z.unknown()).optional(),
  contactName: z.string().min(2).max(120),
  contactPhone: z.string().min(8).max(24),
  contactEmail: z.string().email().optional().or(z.literal("")),
  giftWrap: z.boolean().optional(),
  giftMessage: z.string().max(240).optional(),
  acceptedTerms: z.boolean(),
  clearCart: z.boolean().optional(),
  locale: z.enum(["ar", "en"]).optional(),
});

async function GET_handler() {
  const owner = await getOwnerToken();
  const user = await getSessionUser();
  if (!owner && !user) return NextResponse.json({ orders: [] });
  const db = getDb();
  const orders = toPlainList<Record<string, unknown>>(
    db
      .prepare(
        `SELECT o.*, b.name_ar as branch_name_ar, b.name_en as branch_name_en
         FROM orders o JOIN branches b ON b.id = o.branch_id
         WHERE o.owner_token = ? OR (o.user_id IS NOT NULL AND o.user_id = ?)
         ORDER BY o.created_at DESC`
      )
      .all(owner || "", user?.id ?? "__none__")
  );
  return NextResponse.json({ orders: orders.map((o) => stripSecrets(o)) });
}

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  if (!parsed.data.acceptedTerms) {
    return NextResponse.json(
      { code: "TERMS_REQUIRED", messageAr: "يجب الموافقة على ملخص السعر والشروط قبل إصدار الطلب." },
      { status: 422 }
    );
  }

  let owner = await getOwnerToken();
  let setCookie = false;
  if (!owner) {
    owner = generateOwnerToken();
    setCookie = true;
  }
  const user = await getSessionUser();
  const db = getDb();

  if (parsed.data.idempotencyKey) {
    const prior = toPlain<{ response_json: string }>(
      db.prepare("SELECT response_json FROM idempotency_keys WHERE key = ? AND scope = ?").get(parsed.data.idempotencyKey, `order:${owner}`)
    );
    if (prior) {
      try { return NextResponse.json(JSON.parse(prior.response_json), { status: 201 }); } catch { /* continue */ }
    }
  }

  let quoteCalc: QuoteCalculation;
  let quoteId: string;
  let rateSnapshotId: string;

  if (parsed.data.quoteId) {
    const q = toPlain<{
      id: string;
      owner_token: string;
      status: string;
      expires_at: string;
      rate_snapshot_id: string;
      payload_json: string;
    }>(db.prepare("SELECT * FROM quotes WHERE id = ?").get(parsed.data.quoteId));
    if (q && q.owner_token !== owner) {
      return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
    }
    if (!q || q.status !== "active" || new Date(q.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        {
          code: "QUOTE_EXPIRED",
          requiresAcceptance: true,
          paymentStarted: false,
          nextAction: "REVIEW_NEW_QUOTE",
          messageAr: "انتهت مهلة تثبيت السعر. اضغط «حدّث السعر» لمراجعة الإجمالي الجديد قبل الدفع.",
          messageEn: "Your price quote has expired. Refresh to review the updated total before paying.",
        },
        { status: 409 }
      );
    }
    quoteCalc = JSON.parse(q.payload_json) as QuoteCalculation;
    quoteId = q.id;
    rateSnapshotId = q.rate_snapshot_id;
  } else if (parsed.data.items && parsed.data.items.length > 0) {
    await getFreshRateSnapshot();
    const fresh = createQuoteForLines({
      ownerToken: owner,
      items: parsed.data.items,
      couponCode: parsed.data.couponCode,
      fulfillmentMethod: parsed.data.fulfillmentMethod,
      governorate: parsed.data.governorate,
      giftWrap: parsed.data.giftWrap,
    });
    if (!fresh.ok) {
      return NextResponse.json(fresh, { status: fresh.status });
    }
    quoteCalc = fresh.calculation;
    quoteId = fresh.quoteId;
    rateSnapshotId = fresh.rateSnapshotId;
  } else {
    return NextResponse.json({ code: "EMPTY_ORDER", messageAr: "لا توجد قطع في الطلب." }, { status: 422 });
  }

  // Acquire atomic hold on all unique physical units
  const unitIds = quoteCalc.lines.map((l) => l.unitId).filter((u): u is string => Boolean(u));
  if (unitIds.length > 0) {
    const hold = createAtomicHold({ ownerToken: owner, unitIds, quoteId, ttlSeconds: 600 });
    if (!hold.ok) {
      return NextResponse.json(hold, { status: 409 });
    }
  }

  const orderId = newId("ord");
  const orderNumber = `EG-2026-${Math.floor(10000 + Math.random() * 89999)}`;
  const now = nowIso();

  withTx((tx) => {
    tx.prepare(
      `INSERT INTO orders
       (id, order_number, owner_token, user_id, branch_id, market_code, currency, quote_id, status, payment_status, fulfillment_method, contact_name, contact_phone, contact_email, shipping_address_json, gift_wrap_option, gift_message, total_minor, deposit_applied_minor, remaining_due_minor, rate_snapshot_id, source_channel, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'br_seyouf', 'eg', 'EGP', ?, 'awaiting_payment', 'created', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web', ?, ?)`
    ).run(
      orderId,
      orderNumber,
      owner,
      user?.id ?? null,
      quoteId,
      parsed.data.fulfillmentMethod,
      parsed.data.contactName,
      parsed.data.contactPhone,
      parsed.data.contactEmail || null,
      parsed.data.shippingAddress ? JSON.stringify(parsed.data.shippingAddress) : null,
      parsed.data.giftWrap ? "luxury_box" : null,
      parsed.data.giftMessage || null,
      quoteCalc.payableMinor,
      quoteCalc.settledDepositsAppliedMinor,
      quoteCalc.remainingDueMinor,
      rateSnapshotId,
      now,
      now
    );

    const insLine = tx.prepare(
      `INSERT INTO order_lines
       (id, order_id, product_id, variant_id, unit_id, title_ar, title_en, karat, quantity, gross_micro_grams, billable_micro_grams, rate_sell_per_gram_minor, metal_minor, workmanship_minor, stones_minor, extras_minor, discount_minor, tax_minor, line_total_minor, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of quoteCalc.lines) {
      insLine.run(
        newId("oln"),
        orderId,
        l.productId,
        l.variantId,
        l.unitId ?? null,
        l.titleAr,
        l.titleEn,
        l.karat,
        l.quantity,
        l.grossMicroGrams,
        l.billableMicroGrams,
        l.rateSellPerGramMinor,
        l.metalMinor,
        l.workmanshipMinor,
        l.stonesMinor,
        l.extrasMinor,
        l.discountMinor,
        l.taxMinor,
        l.lineTotalMinor,
        JSON.stringify(l)
      );
    }

    tx.prepare("UPDATE quotes SET status = 'converted' WHERE id = ?").run(quoteId);

    if (parsed.data.clearCart) {
      const cart = toPlain<{ id: string }>(tx.prepare("SELECT id FROM carts WHERE owner_token = ?").get(owner));
      if (cart) {
        tx.prepare("DELETE FROM cart_lines WHERE cart_id = ?").run(cart.id);
        tx.prepare("UPDATE carts SET coupon_code = NULL WHERE id = ?").run(cart.id);
      }
    }
  });

  // Transactional email (best effort, deduped per order): the order is
  // already committed above; mail status is recorded in email_outbox.
  const emailTo = parsed.data.contactEmail || user?.email || "";
  if (emailTo) {
    const locale = normalizeEmailLocale(parsed.data.locale ?? user?.locale);
    const queued = enqueueEmail({
      to: emailTo,
      template: "order_confirmation",
      locale,
      userId: user?.id ?? null,
      dedupeKey: `order:${orderId}`,
      data: {
        fullName: parsed.data.contactName,
        orderNumber,
        totalFormatted: formatMoney(quoteCalc.payableMinor, locale),
        remainingFormatted:
          quoteCalc.remainingDueMinor > 0
            ? formatMoney(quoteCalc.remainingDueMinor, locale)
            : undefined,
        accountUrl: `${appBaseUrl()}/eg/${locale}/account`,
      },
    });
    await flushPostgresNow().catch(() => undefined);
    if (queued) await deliverEmail(queued.id);
  }

  const responseBody = {
    ok: true,
    orderId,
    orderNumber,
    totalMinor: quoteCalc.payableMinor,
    remainingDueMinor: quoteCalc.remainingDueMinor,
    currency: "EGP",
  };
  if (parsed.data.idempotencyKey) {
    db.prepare(
      "INSERT OR REPLACE INTO idempotency_keys (key, scope, response_status, response_json, created_at) VALUES (?, ?, 201, ?, ?)"
    ).run(parsed.data.idempotencyKey, `order:${owner}`, JSON.stringify(responseBody), nowIso());
  }
  const res = NextResponse.json(responseBody, { status: 201 });
  if (setCookie) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
