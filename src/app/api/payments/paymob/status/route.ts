import { NextRequest, NextResponse } from "next/server";
import { getDb, toPlain } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { durableRead, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

/**
 * GET /api/payments/paymob/status?orderId=...
 * Owner-only payment status read for the processing page poll. Reflects the
 * webhook-confirmed state stored on the order, never redirect parameters.
 */
async function GET_handler(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get("orderId") ?? "";
  if (!orderId) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });

  const db = getDb();
  const order = toPlain<{
    id: string;
    order_number: string;
    owner_token: string;
    user_id: string | null;
    status: string;
    payment_status: string;
    remaining_due_minor: number;
    currency: string;
  }>(
    db
      .prepare(
        "SELECT id, order_number, owner_token, user_id, status, payment_status, remaining_due_minor, currency FROM orders WHERE id = ? OR order_number = ? LIMIT 1"
      )
      .get(orderId, orderId)
  );
  if (!order) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  const owner = await getOwnerToken();
  const user = await getSessionUser();
  const isStaff = user && ["admin", "sales", "finance"].includes(user.role);
  if (owner !== order.owner_token && !(user && (user.id === order.user_id || isStaff))) {
    return NextResponse.json({ code: "FORBIDDEN" }, { status: 403 });
  }

  const uiStatus =
    order.payment_status === "captured"
      ? "success"
      : order.payment_status === "failed"
        ? "failed"
        : order.payment_status === "voided"
          ? "cancelled"
          : order.payment_status === "pending" || order.payment_status === "needs_review"
            ? "pending"
            : "processing";

  return NextResponse.json({
    orderId: order.id,
    orderNumber: order.order_number,
    orderStatus: order.status,
    paymentStatus: order.payment_status,
    uiStatus,
    amountMinor: order.remaining_due_minor,
    currency: order.currency,
    sandbox: true,
  });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  // Refresh from Neon: the capture may have been flushed by the webhook
  // instance while this instance still holds the pending copy.
  return durableRead(() => GET_handler(...args), { refreshTables: PAYMENT_REFRESH_TABLES });
}
