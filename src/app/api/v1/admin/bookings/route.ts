import { NextRequest, NextResponse } from "next/server";
import { getDb, newId, nowIso, toPlain, writeAudit } from "@/lib/db";
import { assertBranchAccess, canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { applyDepositToOrderOnce, createQuoteForLines } from "@/lib/store-service";
import { durableMutation } from "@/lib/pg-sync";

async function POST_handler(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin", "sales"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), { status: user ? 403 : 401 });
  }
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const booking = toPlain<{
    id: string;
    branch_id: string;
    status: string;
    contact_name: string;
    contact_phone: string;
    deposit_minor: number;
    deposit_status: string;
    items_json: string;
    converted_order_id: string | null;
  }>(db.prepare("SELECT * FROM bookings WHERE id = ?").get(body.bookingId));
  if (!booking) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  if (!assertBranchAccess(user!, booking.branch_id)) {
    return NextResponse.json({ code: "BRANCH_FORBIDDEN", messageAr: "غير مصرح لك بالوصول لبيانات هذا الفرع." }, { status: 403 });
  }

  if (body.action === "check_in") {
    db.prepare("UPDATE bookings SET status = 'checked_in', updated_at = ? WHERE id = ?").run(nowIso(), booking.id);
    writeAudit({ actorId: user!.id, actorRole: user!.role, branchId: booking.branch_id, action: "BOOKING_CHECK_IN", entityType: "booking", entityId: booking.id });
    return NextResponse.json({ ok: true, status: "checked_in" });
  }

  if (body.action === "convert_to_order") {
    if (booking.converted_order_id) {
      return NextResponse.json({ code: "ALREADY_CONVERTED", orderId: booking.converted_order_id, messageAr: "تم تحويل هذا الحجز لطلب مسبقًا." }, { status: 409 });
    }
    const items = JSON.parse(booking.items_json || "[]") as Array<{ productId: string; variantId?: string; unitId?: string }>;
    const effectiveItems =
      items.length > 0
        ? items.map((i) => ({ productId: i.productId, variantId: i.variantId || "", unitId: i.unitId, quantity: 1 }))
        : [{ productId: "prod_pricing_ring", variantId: "var_pr_17", quantity: 1 }];

    // Lookup missing variantIds cleanly
    const resolved = effectiveItems.map((it) => {
      if (it.variantId) return it;
      const v = toPlain<{ id: string }>(db.prepare("SELECT id FROM variants WHERE product_id = ? LIMIT 1").get(it.productId));
      return { ...it, variantId: v?.id ?? "" };
    }).filter((x) => x.variantId);

    const qt = createQuoteForLines({
      ownerToken: `pos_${user!.id}`,
      items: resolved,
      fulfillmentMethod: "pickup",
    });
    if (!qt.ok) return NextResponse.json(qt, { status: qt.status });

    const orderId = newId("ord");
    const orderNumber = `POS-2026-${Math.floor(10000 + Math.random() * 89999)}`;
    const now = nowIso();
    db.prepare(
      `INSERT INTO orders
       (id, order_number, owner_token, branch_id, market_code, currency, quote_id, booking_id, status, payment_status, fulfillment_method, contact_name, contact_phone, total_minor, deposit_applied_minor, remaining_due_minor, rate_snapshot_id, source_channel, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'eg', 'EGP', ?, ?, 'awaiting_payment', 'created', 'pickup', ?, ?, ?, 0, ?, ?, 'pos', ?, ?)`
    ).run(orderId, orderNumber, `pos_${user!.id}`, booking.branch_id, qt.quoteId, booking.id, booking.contact_name, booking.contact_phone, qt.calculation.payableMinor, qt.calculation.payableMinor, qt.rateSnapshotId, now, now);

    for (const l of qt.calculation.lines) {
      db.prepare(
        `INSERT INTO order_lines
         (id, order_id, product_id, variant_id, unit_id, title_ar, title_en, karat, quantity, gross_micro_grams, billable_micro_grams, rate_sell_per_gram_minor, metal_minor, workmanship_minor, stones_minor, extras_minor, discount_minor, tax_minor, line_total_minor, snapshot_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(newId("oln"), orderId, l.productId, l.variantId, l.unitId ?? null, l.titleAr, l.titleEn, l.karat, l.quantity, l.grossMicroGrams, l.billableMicroGrams, l.rateSellPerGramMinor, l.metalMinor, l.workmanshipMinor, l.stonesMinor, l.extrasMinor, l.discountMinor, l.taxMinor, l.lineTotalMinor, JSON.stringify(l));
    }

    let depositResult = null;
    if (booking.deposit_minor > 0 && booking.deposit_status === "paid") {
      depositResult = applyDepositToOrderOnce({ bookingId: booking.id, orderId, actorId: user!.id });
    } else {
      db.prepare("UPDATE bookings SET status = 'completed', converted_order_id = ?, updated_at = ? WHERE id = ?").run(orderId, now, booking.id);
    }

    return NextResponse.json({
      ok: true,
      orderId,
      orderNumber,
      totalMinor: qt.calculation.payableMinor,
      depositResult,
    });
  }

  return NextResponse.json({ code: "INVALID_ACTION" }, { status: 422 });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
