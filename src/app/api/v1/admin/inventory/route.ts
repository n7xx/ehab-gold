import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, nowIso, toPlain, writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { requireAdminRole } from "@/lib/admin-auth";
import { CATALOG_REFRESH_TABLES, durableMutation } from "@/lib/pg-sync";

const PatchSchema = z.object({
  unitId: z.string().min(1),
  quantity: z.number().int().min(0).max(1000).optional(),
  status: z.enum(["available", "held", "allocated", "sold", "in_transfer", "inspection", "repair", "quarantined", "made_to_order"]).optional(),
  branchId: z.string().optional(),
  weightGrams: z.number().positive().max(10000).optional(),
});

async function PATCH_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const d = parsed.data;
  const db = getDb();
  const existing = toPlain<Record<string, unknown>>(
    db.prepare("SELECT * FROM inventory_units WHERE id = ?").get(d.unitId)
  );
  if (!existing) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (existing.status === "sold" && (d.quantity !== undefined || d.status === "available")) {
    return NextResponse.json({ code: "UNIT_SOLD", messageAr: "وحدة مباعة لا يمكن إرجاعها للمخزون من هنا." }, { status: 422 });
  }
  if (d.branchId && !db.prepare("SELECT id FROM branches WHERE id = ?").get(d.branchId)) {
    return NextResponse.json({ code: "BRANCH_NOT_FOUND" }, { status: 422 });
  }
  db.prepare(
    "UPDATE inventory_units SET quantity=?, status=?, branch_id=?, gross_micro_grams=?, updated_at=? WHERE id=?"
  ).run(
    d.quantity ?? Number(existing.quantity),
    d.status ?? String(existing.status),
    d.branchId ?? String(existing.branch_id),
    d.weightGrams !== undefined ? Math.round(d.weightGrams * 1000) : Number(existing.gross_micro_grams),
    nowIso(),
    d.unitId,
  );
  writeAudit({
    actorId: user.id, actorRole: user.role, action: "INVENTORY_UPDATED", entityType: "inventory_unit",
    entityId: d.unitId,
    before: { quantity: existing.quantity, status: existing.status, branch_id: existing.branch_id },
    after: { ...d },
  });
  return NextResponse.json({ ok: true, unitId: d.unitId });
}

export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args), { refreshTables: CATALOG_REFRESH_TABLES });
}
