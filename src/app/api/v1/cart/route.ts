import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, toPlainList } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { createQuoteForLines, getCouponStatus, getProductDetail } from "@/lib/store-service";
import { isPurchasableAvailability, validatePairCustomization } from "@/lib/ux-integrity";
import { durableMutation, durableRead } from "@/lib/pg-sync";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";

async function ensureOwner() {
  const user = await getSessionUser().catch(() => null);
  if (user) return { owner: `user:${user.id}`, isNew: false };
  let owner = await getOwnerToken();
  let isNew = false;
  if (!owner) {
    owner = generateOwnerToken();
    isNew = true;
  }
  return { owner, isNew };
}

function getOrCreateCart(ownerToken: string) {
  const db = getDb();
  let cart = toPlain<{ id: string; owner_token: string; coupon_code: string | null; version: number }>(
    db.prepare("SELECT * FROM carts WHERE owner_token = ?").get(ownerToken)
  );
  if (!cart) {
    const id = newId("crt");
    db.prepare(
      "INSERT INTO carts (id, owner_token, market_code, version, updated_at) VALUES (?, ?, 'eg', 1, ?)"
    ).run(id, ownerToken, nowIso());
    cart = { id, owner_token: ownerToken, coupon_code: null, version: 1 };
  }
  return cart;
}

function hydrateCart(ownerToken: string) {
  const db = getDb();
  const cart = getOrCreateCart(ownerToken);
  const rawLines = toPlainList<{
    id: string;
    product_id: string;
    variant_id: string;
    unit_id: string | null;
    quantity: number;
    options_json: string;
  }>(db.prepare("SELECT * FROM cart_lines WHERE cart_id = ? ORDER BY created_at ASC").all(cart.id));

  const lines = rawLines.map((l) => {
    const det = getProductDetail(l.product_id);
    // UX-001: never silently substitute another variant for a stored line.
    const v = det?.variants.find((x) => x.id === l.variant_id);
    const options = JSON.parse(l.options_json || "{}") as Record<string, unknown>;
    const pair = det?.product.isPairBands ? validatePairCustomization(options) : null;
    return {
      lineId: l.id,
      productId: l.product_id,
      slug: det?.product.slug ?? "",
      nameAr: det?.product.nameAr ?? "",
      nameEn: det?.product.nameEn ?? "",
      imageUrl: v?.imageUrl ?? det?.product.imageUrl ?? "",
      karat: v?.karat ?? det?.product.karat ?? 21,
      variantId: l.variant_id,
      variantMissing: !v,
      sku: v?.sku ?? "",
      variantLabelAr: v?.labelAr ?? "",
      variantLabelEn: v?.labelEn ?? "",
      unitId: l.unit_id ?? v?.unitId ?? null,
      quantity: l.quantity,
      isStandardQty: det?.product.isStandardQty ?? false,
      isPairBands: det?.product.isPairBands ?? false,
      pieceCount: det?.product.pieceCount ?? 1,
      totalPieces: (det?.product.pieceCount ?? 1) * l.quantity,
      maxQty: v?.maxQty ?? 1,
      unitGrossMicroGrams: v?.grossMicroGrams ?? 0,
      unitBillableMicroGrams: v?.billableMicroGrams ?? 0,
      grossMicroGrams: (v?.grossMicroGrams ?? 0) * l.quantity,
      billableMicroGrams: (v?.billableMicroGrams ?? 0) * l.quantity,
      unitPriceMinor: v?.priceMinor ?? 0,
      priceMinor: (v?.priceMinor ?? 0) * l.quantity,
      metalMinor: (v?.metalMinor ?? 0) * l.quantity,
      workmanshipMinor: (v?.workmanshipMinor ?? 0) * l.quantity,
      stonesMinor: (v?.stonesMinor ?? 0) * l.quantity,
      availabilityState: v?.availabilityState ?? "out_of_stock",
      branchNameAr: v?.branchNameAr ?? "",
      branchNameEn: v?.branchNameEn ?? "",
      options: pair?.ok ? { ...pair.value } : options,
      customizationValid: pair ? pair.ok : true,
      purchasable: Boolean(v) && isPurchasableAvailability(v?.availabilityState),
    };
  });

  // Run server calculation preview with coupon if present
  let quotePreview = null;
  let quoteError = null;
  if (lines.length > 0) {
    const qRes = createQuoteForLines({
      ownerToken,
      items: lines.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        unitId: l.unitId,
        quantity: l.quantity,
        options: l.options,
      })),
      couponCode: cart.coupon_code,
      fulfillmentMethod: "pickup",
      previewOnly: true,
    });
    if (qRes.ok) {
      quotePreview = qRes.calculation;
    } else {
      quoteError = { code: qRes.code, messageAr: qRes.messageAr, messageEn: qRes.messageEn };
    }
  }

  return {
    cartId: cart.id,
    version: cart.version,
    couponCode: cart.coupon_code,
    couponStatus: getCouponStatus(cart.coupon_code).status,
    lines,
    count: lines.reduce((a, l) => a + l.quantity, 0),
    quotePreview,
    quoteError,
  };
}

async function GET_handler() {
  await getFreshRateSnapshot();
  const { owner, isNew } = await ensureOwner();
  const data = hydrateCart(owner);
  const res = NextResponse.json(data);
  if (isNew) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

const AddSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  unitId: z.string().nullable().optional(),
  quantity: z.number().int().min(1).max(50).default(1),
  options: z.record(z.string(), z.unknown()).optional(),
});

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = AddSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  await getFreshRateSnapshot();
  const { owner, isNew } = await ensureOwner();
  const db = getDb();
  const cart = getOrCreateCart(owner);

  const det = getProductDetail(parsed.data.productId);
  if (!det) {
    return NextResponse.json({ code: "NOT_FOUND", messageAr: "القطعة غير موجودة.", messageEn: "This piece was not found." }, { status: 404 });
  }
  const variant = det.variants.find((v) => v.id === parsed.data.variantId);
  if (!variant) {
    return NextResponse.json(
      { code: "VARIANT_NOT_FOUND", messageAr: "المقاس واللون اللي اخترتهم مش متاحين حاليًا. اختيارك محفوظ، اختار بديل أو اطلب تنبيه.", messageEn: "Your selected size and color are currently unavailable. Choose an alternative or set an alert." },
      { status: 422 }
    );
  }
  if (parsed.data.unitId && parsed.data.unitId !== variant.unitId) {
    return NextResponse.json(
      { code: "UNIT_MISMATCH", messageAr: "الوحدة المختارة لا تخص هذا المقاس واللون.", messageEn: "The selected unit does not belong to this size and color." },
      { status: 422 }
    );
  }
  if (!isPurchasableAvailability(variant.availabilityState)) {
    const transfer = variant.availabilityState === "transfer";
    return NextResponse.json(
      {
        code: transfer ? "TRANSFER_REQUIRED" : "STOCK_CONFLICT",
        messageAr: transfer ? "القطعة دي محتاجة تأكيد نقلها لفرع السيوف قبل الشراء." : "القطعة دي نفدت مؤقتًا.",
        messageEn: transfer ? "This piece requires confirmed transfer to El-Seyouf before purchase." : "This piece is temporarily sold out.",
      },
      { status: 409 }
    );
  }
  let options: Record<string, unknown> = parsed.data.options ?? {};
  if (det.product.isPairBands) {
    const pair = validatePairCustomization(options);
    if (!pair.ok) {
      return NextResponse.json({ code: "CUSTOMIZATION_INCOMPLETE", field: pair.field, messageAr: pair.messageAr, messageEn: pair.messageEn }, { status: 422 });
    }
    options = { ...pair.value };
  }
  const quantity = det.product.isStandardQty ? parsed.data.quantity : 1;
  if (det.product.isStandardQty && quantity > variant.maxQty) {
    return NextResponse.json(
      { code: "STOCK_CONFLICT", messageAr: `المتاح حاليًا ${variant.maxQty} فقط.`, messageEn: `Only ${variant.maxQty} available right now.` },
      { status: 409 }
    );
  }

  // Check duplicate unique item
  const existing = toPlain<{ id: string; quantity: number }>(
    db
      .prepare("SELECT id, quantity FROM cart_lines WHERE cart_id = ? AND product_id = ? AND variant_id = ?")
      .get(cart.id, parsed.data.productId, parsed.data.variantId)
  );
  if (existing) {
    if (det.product.isStandardQty) {
      if (existing.quantity + quantity > variant.maxQty) {
        return NextResponse.json(
          { code: "STOCK_CONFLICT", messageAr: `المتاح حاليًا ${variant.maxQty} فقط، وسلتك فيها ${existing.quantity}.`, messageEn: `Only ${variant.maxQty} available; your bag already has ${existing.quantity}.`, cart: hydrateCart(owner) },
          { status: 409 }
        );
      }
      db.prepare("UPDATE cart_lines SET quantity = quantity + ? WHERE id = ?").run(quantity, existing.id);
    } else if (det.product.isPairBands) {
      db.prepare("UPDATE cart_lines SET options_json = ? WHERE id = ?").run(JSON.stringify(options), existing.id);
    } else {
      return NextResponse.json(
        {
          code: "DUPLICATE_UNIQUE_ITEM",
          messageAr: "هذه القطعة الفريدة موجودة بالفعل في سلتك.",
          messageEn: "This unique piece is already in your cart.",
          cart: hydrateCart(owner),
        },
        { status: 409 }
      );
    }
  } else {
    db.prepare(
      `INSERT INTO cart_lines (id, cart_id, product_id, variant_id, unit_id, quantity, options_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId("cln"),
      cart.id,
      parsed.data.productId,
      parsed.data.variantId,
      variant.unitId,
      quantity,
      JSON.stringify(options),
      nowIso()
    );
  }
  db.prepare("UPDATE carts SET version = version + 1, updated_at = ? WHERE id = ?").run(nowIso(), cart.id);

  const res = NextResponse.json(hydrateCart(owner), { status: 201 });
  if (isNew) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

async function PATCH_handler(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { owner } = await ensureOwner();
  const db = getDb();
  const cart = getOrCreateCart(owner);

  if (body.couponCode !== undefined) {
    db.prepare("UPDATE carts SET coupon_code = ?, version = version + 1, updated_at = ? WHERE id = ?").run(
      body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
      nowIso(),
      cart.id
    );
  }
  if (body.lineId && (typeof body.quantity === "number" || body.options !== undefined)) {
    const line = toPlain<{ id: string; product_id: string; variant_id: string; quantity: number; options_json: string }>(
      db.prepare("SELECT * FROM cart_lines WHERE id = ? AND cart_id = ?").get(body.lineId, cart.id)
    );
    if (!line) return NextResponse.json({ code: "NOT_FOUND", messageAr: "سطر السلة غير موجود.", messageEn: "Cart line not found." }, { status: 404 });
    const det = getProductDetail(line.product_id);
    const variant = det?.variants.find((v) => v.id === line.variant_id);
    if (typeof body.quantity === "number") {
      if (!det?.product.isStandardQty) {
        return NextResponse.json({ code: "INVALID_QUANTITY", messageAr: "القطعة الفريدة أو الطقم الكامل بعدد واحد فقط.", messageEn: "A unique piece or full set is quantity one only." }, { status: 422 });
      }
      if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > (variant?.maxQty ?? 1)) {
        return NextResponse.json({ code: "STOCK_CONFLICT", messageAr: `الكمية لازم تكون بين 1 و${variant?.maxQty ?? 1}.`, messageEn: `Quantity must be between 1 and ${variant?.maxQty ?? 1}.` }, { status: 422 });
      }
      db.prepare("UPDATE cart_lines SET quantity = ? WHERE id = ? AND cart_id = ?").run(body.quantity, body.lineId, cart.id);
    }
    if (body.options !== undefined) {
      if (!det?.product.isPairBands) {
        return NextResponse.json({ code: "CUSTOMIZATION_NOT_SUPPORTED", messageAr: "القطعة دي ملهاش مقاسات مخصصة قابلة للتعديل.", messageEn: "This piece has no editable custom sizes." }, { status: 422 });
      }
      const pair = validatePairCustomization(body.options as Record<string, unknown>);
      if (!pair.ok) {
        return NextResponse.json({ code: "CUSTOMIZATION_INCOMPLETE", field: pair.field, messageAr: pair.messageAr, messageEn: pair.messageEn }, { status: 422 });
      }
      db.prepare("UPDATE cart_lines SET options_json = ? WHERE id = ? AND cart_id = ?").run(JSON.stringify(pair.value), body.lineId, cart.id);
    }
    db.prepare("UPDATE carts SET version = version + 1, updated_at = ? WHERE id = ?").run(nowIso(), cart.id);
  }

  return NextResponse.json(hydrateCart(owner));
}

async function DELETE_handler(req: NextRequest) {
  const lineId = req.nextUrl.searchParams.get("lineId");
  const { owner } = await ensureOwner();
  const db = getDb();
  const cart = getOrCreateCart(owner);
  if (lineId) {
    db.prepare("DELETE FROM cart_lines WHERE id = ? AND cart_id = ?").run(lineId, cart.id);
  } else {
    db.prepare("DELETE FROM cart_lines WHERE cart_id = ?").run(cart.id);
    db.prepare("UPDATE carts SET coupon_code = NULL WHERE id = ?").run(cart.id);
  }
  db.prepare("UPDATE carts SET version = version + 1, updated_at = ? WHERE id = ?").run(nowIso(), cart.id);
  return NextResponse.json(hydrateCart(owner));
}

export async function DELETE(...args: Parameters<typeof DELETE_handler>) {
  return durableMutation(() => DELETE_handler(...args));
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
