import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain, toPlainList, withTx, writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { productSearchTokens, requireAdminRole } from "@/lib/admin-auth";
import { CATALOG_REFRESH_TABLES, durableMutation, durableRead } from "@/lib/pg-sync";

const Karat = z.union([z.literal(14), z.literal(18), z.literal(21), z.literal(22), z.literal(24)]);
const ImageUrl = z.string().min(1).max(1000).refine(
  (v) => v.startsWith("/") || v.startsWith("https://"),
  "image must be a site path or https URL",
);

const CreateSchema = z.object({
  nameAr: z.string().min(2).max(160),
  nameEn: z.string().min(2).max(160),
  descriptionAr: z.string().max(2000).optional().default(""),
  descriptionEn: z.string().max(2000).optional().default(""),
  categorySlug: z.string().min(2).max(60),
  karat: Karat,
  weightGrams: z.number().positive().max(10000),
  workmanshipEgpPerGram: z.number().min(0).max(100000),
  imageUrl: ImageUrl,
  quantity: z.number().int().min(0).max(1000).default(1),
  branchId: z.string().default("br_seyouf"),
  featured: z.boolean().optional().default(false),
});

const PatchSchema = z.object({
  productId: z.string().min(1),
  nameAr: z.string().min(2).max(160).optional(),
  nameEn: z.string().min(2).max(160).optional(),
  descriptionAr: z.string().max(2000).optional(),
  descriptionEn: z.string().max(2000).optional(),
  categorySlug: z.string().min(2).max(60).optional(),
  karat: Karat.optional(),
  status: z.enum(["active", "archived", "draft"]).optional(),
  featured: z.boolean().optional(),
  isNew: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  workmanshipEgpPerGram: z.number().min(0).max(100000).optional(),
  imageUrl: ImageUrl.optional(),
});

async function GET_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content", "sales", "pricing", "finance", "support"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const db = getDb();
  const products = toPlainList<Record<string, unknown>>(
    db.prepare(
      `SELECT p.id, p.slug, p.name_ar, p.name_en, p.description_ar, p.description_en,
              p.category_slug, p.karat, p.status, p.featured, p.is_new, p.is_bestseller,
              p.workmanship_type, p.workmanship_value, p.image_url, p.created_at,
              (SELECT COALESCE(SUM(u.quantity),0) FROM inventory_units u
                WHERE u.product_id = p.id AND u.status = 'available') AS available_units,
              (SELECT COUNT(*) FROM variants v WHERE v.product_id = p.id) AS variant_count
       FROM products p ORDER BY p.created_at DESC LIMIT 300`
    ).all()
  );
  const variants = toPlainList<Record<string, unknown>>(
    db.prepare(
      `SELECT v.*, (SELECT COALESCE(SUM(u.quantity),0) FROM inventory_units u
                      WHERE u.variant_id = v.id AND u.status = 'available') AS available_quantity
       FROM variants v ORDER BY v.product_id, v.gross_micro_grams ASC`
    ).all()
  );
  const units = toPlainList<Record<string, unknown>>(
    db.prepare(
      `SELECT u.id, u.unit_code, u.variant_id, u.product_id, u.branch_id, u.status,
              u.quantity, u.gross_micro_grams, p.name_ar AS product_ar, v.label_ar AS variant_ar, v.karat, b.name_ar AS branch_ar
       FROM inventory_units u
       JOIN products p ON p.id = u.product_id
       JOIN variants v ON v.id = u.variant_id
       JOIN branches b ON b.id = u.branch_id
       ORDER BY u.updated_at DESC LIMIT 500`
    ).all()
  );
  const categories = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT slug, name_ar, name_en, group_type FROM categories ORDER BY sort_order ASC").all()
  );
  const branches = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, slug, name_ar, name_en FROM branches ORDER BY id ASC").all()
  );
  return NextResponse.json({ products, variants, units, categories, branches });
}

async function POST_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = CreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const category = db.prepare("SELECT slug, name_ar, name_en FROM categories WHERE slug = ?").get(d.categorySlug) as
    | { slug: string; name_ar: string; name_en: string } | undefined;
  if (!category) return NextResponse.json({ code: "CATEGORY_NOT_FOUND" }, { status: 422 });
  const branch = db.prepare("SELECT id FROM branches WHERE id = ?").get(d.branchId);
  if (!branch) return NextResponse.json({ code: "BRANCH_NOT_FOUND" }, { status: 422 });
  const productId = newId("prod");
  const variantId = newId("var");
  const base = d.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "product";
  const slug = `${base}-${productId.slice(-6)}`;
  const microGrams = Math.round(d.weightGrams * 1000);
  const tokens = productSearchTokens([d.nameAr, d.nameEn, d.descriptionAr, d.descriptionEn, category.name_ar, category.name_en, d.categorySlug, `${d.karat}k`, d.karat, slug]);
  withTx((tx) => {
    tx.prepare(
      `INSERT INTO products (id, slug, sku_prefix, category_slug, name_ar, name_en, description_ar, description_en, karat, workmanship_type, workmanship_value, image_url, gallery_json, search_tokens, featured, is_new, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'per_gram', ?, ?, ?, ?, ?, 1, 'active', ?)`
    ).run(productId, slug, slug.slice(0, 24).toUpperCase(), d.categorySlug, d.nameAr, d.nameEn,
      d.descriptionAr, d.descriptionEn, d.karat, Math.round(d.workmanshipEgpPerGram * 100),
      d.imageUrl, JSON.stringify([d.imageUrl]), tokens, d.featured ? 1 : 0, nowIso());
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
  writeAudit({ actorId: user.id, actorRole: user.role, action: "PRODUCT_CREATED", entityType: "product", entityId: productId, after: { slug, quantity: d.quantity, workmanshipEgpPerGram: d.workmanshipEgpPerGram } });
  return NextResponse.json({ ok: true, productId, variantId, slug }, { status: 201 });
}

async function PATCH_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content", "pricing"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const d = parsed.data;
  // Manufacturing-fee changes are pricing-sensitive: admin/pricing only.
  if (d.workmanshipEgpPerGram !== undefined && !["admin", "pricing"].includes(user.role)) {
    return NextResponse.json(requireAuthError("FORBIDDEN"), { status: 403 });
  }
  const db = getDb();
  const existing = toPlain<Record<string, unknown>>(
    db.prepare("SELECT * FROM products WHERE id = ?").get(d.productId)
  );
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (d.categorySlug && !db.prepare("SELECT slug FROM categories WHERE slug = ?").get(d.categorySlug)) {
    return NextResponse.json({ code: "CATEGORY_NOT_FOUND" }, { status: 422 });
  }
  const next = {
    name_ar: d.nameAr ?? String(existing.name_ar),
    name_en: d.nameEn ?? String(existing.name_en),
    description_ar: d.descriptionAr ?? String(existing.description_ar ?? ""),
    description_en: d.descriptionEn ?? String(existing.description_en ?? ""),
    category_slug: d.categorySlug ?? String(existing.category_slug),
    karat: d.karat ?? Number(existing.karat),
    status: d.status ?? String(existing.status),
    featured: d.featured !== undefined ? (d.featured ? 1 : 0) : Number(existing.featured ?? 0),
    is_new: d.isNew !== undefined ? (d.isNew ? 1 : 0) : Number(existing.is_new ?? 0),
    is_bestseller: d.isBestseller !== undefined ? (d.isBestseller ? 1 : 0) : Number(existing.is_bestseller ?? 0),
    workmanship_value: d.workmanshipEgpPerGram !== undefined
      ? Math.round(d.workmanshipEgpPerGram * 100) : Number(existing.workmanship_value),
    image_url: d.imageUrl ?? String(existing.image_url),
  };
  const tokens = productSearchTokens([next.name_ar, next.name_en, next.description_ar, next.description_en, next.category_slug, `${next.karat}k`, next.karat, String(existing.slug), String(existing.sku_prefix)]);
  withTx((tx) => {
    tx.prepare(
      `UPDATE products SET name_ar=?, name_en=?, description_ar=?, description_en=?, category_slug=?,
        karat=?, status=?, featured=?, is_new=?, is_bestseller=?, workmanship_type='per_gram',
        workmanship_value=?, image_url=?, gallery_json=?, search_tokens=? WHERE id=?`
    ).run(next.name_ar, next.name_en, next.description_ar, next.description_en, next.category_slug,
      next.karat, next.status, next.featured, next.is_new, next.is_bestseller,
      next.workmanship_value, next.image_url, JSON.stringify([next.image_url]), tokens, d.productId);
    if (d.karat !== undefined || d.imageUrl !== undefined) {
      tx.prepare("UPDATE variants SET karat = COALESCE(?, karat), image_url = COALESCE(?, image_url) WHERE product_id = ?")
        .run(d.karat ?? null, d.imageUrl ?? null, d.productId);
    }
  });
  writeAudit({
    actorId: user.id, actorRole: user.role, action: "PRODUCT_UPDATED", entityType: "product",
    entityId: d.productId,
    before: { workmanship_value: existing.workmanship_value, status: existing.status },
    after: { ...d },
  });
  return NextResponse.json({ ok: true, productId: d.productId, slug: existing.slug });
}

async function DELETE_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const productId = req.nextUrl.searchParams.get("productId") ?? "";
  if (!productId) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const db = getDb();
  const existing = db.prepare("SELECT id, slug FROM products WHERE id = ?").get(productId) as { id: string; slug: string } | undefined;
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  // Soft delete: archive keeps order/invoice history intact.
  db.prepare("UPDATE products SET status = 'archived' WHERE id = ?").run(productId);
  writeAudit({ actorId: user.id, actorRole: user.role, action: "PRODUCT_ARCHIVED", entityType: "product", entityId: productId, after: { slug: existing.slug } });
  return NextResponse.json({ ok: true, archived: true });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
export async function DELETE(...args: Parameters<typeof DELETE_handler>) {
  return durableMutation(() => DELETE_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
