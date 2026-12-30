import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, toPlainList } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { createQuoteForLines, getProductDetail } from "@/lib/store-service";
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
    const v = det?.variants.find((x) => x.id === l.variant_id) ?? det?.variants[0];
    return {
      lineId: l.id,
      productId: l.product_id,
      slug: det?.product.slug ?? "",
      nameAr: det?.product.nameAr ?? "",
      nameEn: det?.product.nameEn ?? "",
      imageUrl: v?.imageUrl ?? det?.product.imageUrl ?? "",
      karat: v?.karat ?? det?.product.karat ?? 21,
      variantId: v?.id ?? l.variant_id,
      variantLabelAr: v?.labelAr ?? "",
      variantLabelEn: v?.labelEn ?? "",
      unitId: l.unit_id ?? v?.unitId ?? null,
      quantity: l.quantity,
      isStandardQty: det?.product.isStandardQty ?? false,
      maxQty: v?.maxQty ?? 1,
      grossMicroGrams: (v?.grossMicroGrams ?? 0) * l.quantity,
      billableMicroGrams: (v?.billableMicroGrams ?? 0) * l.quantity,
      priceMinor: (v?.priceMinor ?? 0) * l.quantity,
      metalMinor: (v?.metalMinor ?? 0) * l.quantity,
      workmanshipMinor: (v?.workmanshipMinor ?? 0) * l.quantity,
      stonesMinor: (v?.stonesMinor ?? 0) * l.quantity,
      availabilityState: v?.availabilityState ?? "out_of_stock",
      branchNameAr: v?.branchNameAr ?? "",
      branchNameEn: v?.branchNameEn ?? "",
      options: JSON.parse(l.options_json || "{}"),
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
      })),
      couponCode: cart.coupon_code,
      fulfillmentMethod: "pickup",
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
    return NextResponse.json({ code: "NOT_FOUND", messageAr: "القطعة غير موجودة." }, { status: 404 });
  }

  // Check duplicate unique item
  const existing = toPlain<{ id: string; quantity: number }>(
    db
      .prepare("SELECT id, quantity FROM cart_lines WHERE cart_id = ? AND product_id = ? AND variant_id = ?")
      .get(cart.id, parsed.data.productId, parsed.data.variantId)
  );
  if (existing) {
    if (det.product.isStandardQty) {
      db.prepare("UPDATE cart_lines SET quantity = quantity + ? WHERE id = ?").run(parsed.data.quantity, existing.id);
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
      parsed.data.unitId ?? null,
      det.product.isStandardQty ? parsed.data.quantity : 1,
      JSON.stringify(parsed.data.options ?? {}),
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
  if (body.lineId && typeof body.quantity === "number") {
    const qty = Math.max(1, Math.min(50, Math.floor(body.quantity)));
    db.prepare("UPDATE cart_lines SET quantity = ? WHERE id = ? AND cart_id = ?").run(qty, body.lineId, cart.id);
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
