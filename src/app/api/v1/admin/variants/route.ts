import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, withTx, writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { requireAdminRole } from "@/lib/admin-auth";
import { CATALOG_REFRESH_TABLES, durableMutation } from "@/lib/pg-sync";

const Karat = z.union([z.literal(14), z.literal(18), z.literal(21), z.literal(22), z.literal(24)]);
const CreateSchema = z.object({
  productId: z.string().min(1),
  labelAr: z.string().min(1).max(160),
  labelEn: z.string().min(1).max(160),
  karat: Karat.optional(),
  weightGrams: z.number().positive().max(10000),
  sizeValue: z.number().positive().max(100).nullable().optional(),
  lengthCm: z.number().positive().max(500).nullable().optional(),
  color: z.enum(["yellow", "white", "rose"]).optional().default("yellow"),
  imageUrl: z.string().max(1000).nullable().optional(),
  quantity: z.number().int().min(0).max(1000).default(1),
  branchId: z.string().default("br_seyouf"),
});
const PatchSchema = z.object({
  variantId: z.string().min(1),
  labelAr: z.string().min(1).max(160).optional(),
  labelEn: z.string().min(1).max(160).optional(),
  karat: Karat.optional(),
  weightGrams: z.number().positive().max(10000).optional(),
  sizeValue: z.number().positive().max(100).nullable().optional(),
  lengthCm: z.number().positive().max(500).nullable().optional(),
  color: z.enum(["yellow", "white", "rose"]).optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
  /** Set the total available quantity for this variant (adds/removes units). */
  availableQuantity: z.number().int().min(0).max(1000).optional(),
  branchId: z.string().optional(),
});

function adjustAvailableQuantity(variantId: string, productId: string, target: number, branchId: string, microGrams: number, sku: string) {
  const db = getDb();
  const rows = db.prepare(
    "SELECT id, quantity FROM inventory_units WHERE variant_id = ? AND status = 'available' ORDER BY updated_at ASC"
  ).all(variantId) as Array<{ id: string; quantity: number }>;
  const current = rows.reduce((a, r) => a + Number(r.quantity), 0);
  if (target > current) {
    for (let i = 0; i < target - current; i++) {
      db.prepare(
        `INSERT INTO inventory_units (id, unit_code, variant_id, product_id, branch_id, gross_micro_grams, status, quantity, weighed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'available', 1, ?, ?)`
      ).run(newId("unit"), `${sku}-${Date.now()}-${i + 1}`, variantId, productId, branchId, microGrams, nowIso(), nowIso());
    }
  } else if (target < current) {
    let remaining = current - target;
    for (const r of rows) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(r.quantity));
      const left = Number(r.quantity) - take;
      if (left <= 0) {
        db.prepare("UPDATE inventory_units SET status = 'quarantined', quantity = 0, updated_at = ? WHERE id = ?").run(nowIso(), r.id);
      } else {
        db.prepare("UPDATE inventory_units SET quantity = ?, updated_at = ? WHERE id = ?").run(left, nowIso(), r.id);
      }
      remaining -= take;
    }
  }
  return target;
}

async function POST_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = CreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const product = toPlain<{ id: string; slug: string; karat: number; image_url: string }>(
    db.prepare("SELECT id, slug, karat, image_url FROM products WHERE id = ?").get(d.productId)
  );
  if (!product) return NextResponse.json({ code: "PRODUCT_NOT_FOUND" }, { status: 404 });
  if (!db.prepare("SELECT id FROM branches WHERE id = ?").get(d.branchId)) {
    return NextResponse.json({ code: "BRANCH_NOT_FOUND" }, { status: 422 });
  }
  const variantId = newId("var");
  const sku = `${product.slug}-${variantId.slice(-6)}`;
  const microGrams = Math.round(d.weightGrams * 1000);
  withTx((tx) => {
    tx.prepare(
      `INSERT INTO variants (id, product_id, sku, label_ar, label_en, size_value, length_cm, color, karat, gross_micro_grams, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(variantId, d.productId, sku, d.labelAr, d.labelEn, d.sizeValue ?? null, d.lengthCm ?? null,
      d.color, d.karat ?? product.karat, microGrams, d.imageUrl ?? product.image_url);
    for (let i = 0; i < d.quantity; i++) {
      tx.prepare(
        `INSERT INTO inventory_units (id, unit_code, variant_id, product_id, branch_id, gross_micro_grams, status, quantity, weighed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'available', 1, ?, ?)`
      ).run(newId("unit"), `${sku}-${i + 1}`, variantId, d.productId, d.branchId, microGrams, nowIso(), nowIso());
    }
  });
  writeAudit({ actorId: user.id, actorRole: user.role, action: "VARIANT_CREATED", entityType: "variant", entityId: variantId, after: { productId: d.productId, sku, quantity: d.quantity } });
  return NextResponse.json({ ok: true, variantId, sku }, { status: 201 });
}

async function PATCH_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const existing = toPlain<Record<string, unknown>>(
    db.prepare("SELECT * FROM variants WHERE id = ?").get(d.variantId)
  );
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  const microGrams = d.weightGrams !== undefined ? Math.round(d.weightGrams * 1000) : Number(existing.gross_micro_grams);
  withTx(() => {
    db.prepare(
      `UPDATE variants SET label_ar=?, label_en=?, karat=?, gross_micro_grams=?, size_value=?, length_cm=?, color=?, image_url=? WHERE id=?`
    ).run(
      d.labelAr ?? String(existing.label_ar),
      d.labelEn ?? String(existing.label_en),
      d.karat ?? Number(existing.karat),
      microGrams,
      d.sizeValue !== undefined ? d.sizeValue : (existing.size_value as number | null),
      d.lengthCm !== undefined ? d.lengthCm : (existing.length_cm as number | null),
      d.color ?? String(existing.color ?? "yellow"),
      d.imageUrl !== undefined ? d.imageUrl : (existing.image_url as string | null),
      d.variantId,
    );
    if (d.weightGrams !== undefined) {
      db.prepare("UPDATE inventory_units SET gross_micro_grams = ?, updated_at = ? WHERE variant_id = ? AND status = 'available'")
        .run(microGrams, nowIso(), d.variantId);
    }
    if (d.availableQuantity !== undefined) {
      adjustAvailableQuantity(d.variantId, String(existing.product_id), d.availableQuantity,
        d.branchId ?? "br_seyouf", microGrams, String(existing.sku));
    }
  });
  writeAudit({ actorId: user.id, actorRole: user.role, action: "VARIANT_UPDATED", entityType: "variant", entityId: d.variantId, after: { ...d } });
  return NextResponse.json({ ok: true, variantId: d.variantId });
}

async function DELETE_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const variantId = req.nextUrl.searchParams.get("variantId") ?? "";
  const db = getDb();
  const existing = toPlain<{ id: string; product_id: string; sku: string }>(
    db.prepare("SELECT id, product_id, sku FROM variants WHERE id = ?").get(variantId)
  );
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  const count = (db.prepare("SELECT COUNT(*) AS c FROM variants WHERE product_id = ?").get(existing.product_id) as { c: number }).c;
  if (count <= 1) return NextResponse.json({ code: "LAST_VARIANT", messageAr: "لا يمكن حذف آخر متغير للمنتج." }, { status: 422 });
  withTx(() => {
    db.prepare("UPDATE inventory_units SET status = 'quarantined', quantity = 0, updated_at = ? WHERE variant_id = ? AND status = 'available'")
      .run(nowIso(), variantId);
    db.prepare("DELETE FROM variants WHERE id = ?").run(variantId);
  });
  writeAudit({ actorId: user.id, actorRole: user.role, action: "VARIANT_DELETED", entityType: "variant", entityId: variantId, after: { sku: existing.sku } });
  return NextResponse.json({ ok: true, deleted: true });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
export async function DELETE(...args: Parameters<typeof DELETE_handler>) {
  return durableMutation(() => DELETE_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
