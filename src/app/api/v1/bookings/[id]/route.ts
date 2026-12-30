import { NextRequest, NextResponse } from "next/server";
import { getDb, nowIso, toPlain } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { stripSecrets } from "@/lib/security";
import { rescheduleBookingAtomic } from "@/lib/store-service";
import { durableMutation, durableRead } from "@/lib/pg-sync";
import { cleanPublicBranchAddress } from "@/lib/presentation";

async function GET_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const b = toPlain<Record<string, unknown>>(
    db
      .prepare(
        `SELECT b.*, br.name_ar as branch_name_ar, br.name_en as branch_name_en, br.address_ar, br.address_en
         FROM bookings b JOIN branches br ON br.id = b.branch_id
         WHERE b.id = ? OR b.booking_number = ? LIMIT 1`
      )
      .get(id, id)
  );
  if (!b) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  const token = req.nextUrl.searchParams.get("token");
  const owner = await getOwnerToken();
  const user = await getSessionUser();
  const allowed =
    token === b.access_token ||
    (owner && owner === b.owner_token) ||
    (user && (user.id === b.user_id || ["admin", "sales"].includes(user.role)));
  if (!allowed) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });

  b.address_ar = cleanPublicBranchAddress(String(b.address_ar ?? ""), "ar");
  b.address_en = cleanPublicBranchAddress(String(b.address_en ?? ""), "en");
  return NextResponse.json({ ...stripSecrets(b), items: JSON.parse(String(b.items_json || "[]")) });
}

async function PATCH_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const b = toPlain<{ id: string; deposit_minor: number; deposit_status: string; owner_token: string; user_id: string | null }>(
    db.prepare("SELECT * FROM bookings WHERE id = ?").get(id)
  );
  if (!b) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  const owner = await getOwnerToken();
  const user = await getSessionUser();
  if (owner !== b.owner_token && !(user && (user.id === b.user_id || ["admin", "sales"].includes(user.role)))) {
    return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  }

  if (body.action === "reschedule" && body.newDate && body.newTime) {
    const res = rescheduleBookingAtomic({ bookingId: b.id, newDate: body.newDate, newTime: body.newTime });
    if (!res.ok) return NextResponse.json(res, { status: 409 });
    return NextResponse.json(res);
  }

  if (body.action === "cancel") {
    const nextDepStatus = b.deposit_minor > 0 && b.deposit_status === "paid" ? "refund_pending" : b.deposit_status;
    db.prepare("UPDATE bookings SET status = 'cancelled', deposit_status = ?, updated_at = ? WHERE id = ?").run(
      nextDepStatus,
      nowIso(),
      b.id
    );
    return NextResponse.json({ ok: true, status: "cancelled", depositStatus: nextDepStatus });
  }

  return NextResponse.json({ code: "INVALID_ACTION" }, { status: 422 });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args));
}
