import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlainList, withTx, writeAudit } from "@/lib/db";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/security";
import { durableMutation, durableRead } from "@/lib/pg-sync";

const CreateSchema = z.object({
  nameAr: z.string().min(2).max(160),
  nameEn: z.string().min(2).max(160),
  categorySlug: z.string().min(2).max(60),
  karat: z.union([z.literal(14), z.literal(18), z.literal(21), z.literal(22), z.literal(24)]),
  weightGrams: z.number().positive().max(10000),
  workmanshipEgpPerGram: z.number().min(0).max(100000),
  imageUrl: z.string().min(1).max(500),
  quantity: z.number().int().min(1).max(1000).default(1),
  branchId: z.string().default("br_seyouf"),
});

const PatchSchema = z.object({
  productId: z.string().min(1),
  status: z.enum(["active", "archived"]).optional(),
  featured: z.boolean().optional(),
  workmanshipEgpPerGram: z.number().min(0).max(100000).optional(),
});

async function requireAdmin(req: NextRequest) {
  if (!assertSameOrigin(req)) return null;
  const user = await getSessionUser();
  return canPerformRole(user, ["admin", "inventory", "content"]) ? user : null;
}

async function GET_handler(req: NextRequest) {
  const user = await requireAdmin(req);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const db = getDb();
  const products = toPlainList<Record<string, unknown>>(
    db.prepare(
      `SELECT p.id, p.slug, p.name_ar, p.name_en, p.category_slug, p.karat, p.status, p.featured,
              p.workmanship_type, p.workmanship_value, p.image_url,
              (SELECT COUNT(*) FROM inventory_units u WHERE u.product_id = p.id AND u.status = 'available') AS available_units
       FROM products p ORDER BY p.created_at DESC LIMIT 200`
    ).all()
  );
  return NextResponse.json({ products });
}

async function POST_handler(req: NextRequest) {
  const user = await requireAdmin(req);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = CreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const category = db.prepare("SELECT slug FROM categories WHERE slug = ?").get(d.categorySlug);
  if (!category) return NextResponse.json({ code: "CATEGORY_NOT_FOUND" }, { status: 422 });
  const productId = newId("prod");
  const variantId = newId("var");
  const slug = `${d.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${productId.slice(-6)}`;
  const microGrams = Math.round(d.weightGrams * 1000);
  withTx((tx) => {
    tx.prepare(
      `INSERT INTO products (id, slug, sku_prefix, category_slug, name_ar, name_en, description_ar, description_en, karat, workmanship_type, workmanship_value, image_url, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '', '', ?, 'per_gram', ?, ?, 'active', ?)`
    ).run(productId, slug, slug.slice(0, 12).toUpperCase(), d.categorySlug, d.nameAr, d.nameEn, d.karat, Math.round(d.workmanshipEgpPerGram * 100), d.imageUrl, nowIso());
    tx.prepare(
      `INSERT INTO variants (id, product_id, sku, label_ar, label_en, karat, gross_micro_grams, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(variantId, productId, `${slug}-v1`, d.nameAr, d.nameEn, d.karat, microGrams, d.imageUrl);
    for (let i = 0; i < d.quantity; i++) {
      tx.prepare(
        `INSERT INTO inventory_units (id, unit_code, variant_id, product_id, branch_id, gross_micro_grams, status, quantity, weighed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'available', 1, ?, ?)`
      ).run(newId("unit"), `${slug}-${i + 1}`, variantId, productId, d.branchId, microGrams, nowIso(), nowIso());
    }
  });
  writeAudit({ actorId: user.id, actorRole: user.role, action: "PRODUCT_CREATED", entityType: "product", entityId: productId, after: { slug, quantity: d.quantity } });
  return NextResponse.json({ ok: true, productId, slug }, { status: 201 });
}

async function PATCH_handler(req: NextRequest) {
  const user = await requireAdmin(req);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const existing = db.prepare("SELECT id FROM products WHERE id = ?").get(d.productId);
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (d.status) db.prepare("UPDATE products SET status = ? WHERE id = ?").run(d.status, d.productId);
  if (d.featured !== undefined) db.prepare("UPDATE products SET featured = ? WHERE id = ?").run(d.featured ? 1 : 0, d.productId);
  if (d.workmanshipEgpPerGram !== undefined) {
    db.prepare("UPDATE products SET workmanship_value = ? WHERE id = ?").run(Math.round(d.workmanshipEgpPerGram * 100), d.productId);
  }
  writeAudit({ actorId: user.id, actorRole: user.role, action: "PRODUCT_UPDATED", entityType: "product", entityId: d.productId, after: { ...d } });
  return NextResponse.json({ ok: true });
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
