import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, nowIso, toPlain, writeAudit } from "@/lib/db";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/security";
import { durableMutation } from "@/lib/pg-sync";

const PatchSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(["awaiting_payment", "confirmed", "preparing", "ready_for_pickup", "shipped", "delivered", "cancelled"]),
  reason: z.string().max(300).optional(),
});

const TRANSITIONS: Record<string, string[]> = {
  awaiting_payment: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup", "shipped", "cancelled"],
  ready_for_pickup: ["delivered"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  on_hold: ["confirmed", "cancelled"],
};

async function PATCH_handler(req: NextRequest) {
  if (!assertSameOrigin(req)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin", "sales", "finance"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), { status: user ? 403 : 401 });
  }
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const db = getDb();
  const order = toPlain<{ id: string; status: string; branch_id: string; payment_status: string }>(
    db.prepare("SELECT id, status, branch_id, payment_status FROM orders WHERE id = ?").get(parsed.data.orderId)
  );
  if (!order) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  const allowed = TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(parsed.data.status)) {
    return NextResponse.json(
      { code: "INVALID_TRANSITION", messageAr: `لا يمكن نقل الطلب من ${order.status} إلى ${parsed.data.status}.` },
      { status: 409 }
    );
  }
  if (parsed.data.status === "confirmed" && order.payment_status !== "captured") {
    return NextResponse.json(
      { code: "PAYMENT_REQUIRED", messageAr: "لا يمكن تأكيد الطلب قبل تأكيد الدفع." },
      { status: 409 }
    );
  }
  db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(parsed.data.status, nowIso(), order.id);
  writeAudit({
    actorId: user!.id,
    actorRole: user!.role,
    branchId: order.branch_id,
    action: "ORDER_STATUS_CHANGED",
    entityType: "order",
    entityId: order.id,
    reason: parsed.data.reason,
    before: { status: order.status },
    after: { status: parsed.data.status },
  });
  return NextResponse.json({ ok: true, status: parsed.data.status });
}

export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args));
}
