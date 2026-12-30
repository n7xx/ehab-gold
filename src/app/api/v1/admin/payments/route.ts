import { NextRequest, NextResponse } from "next/server";
import { getDb, toPlain } from "@/lib/db";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { durableRead, PAYMENT_REFRESH_TABLES } from "@/lib/pg-sync";

/** Paymob/test payment attempts for admin. Test rows never count as revenue. */
async function GET_handler(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin", "finance", "sales"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), {
      status: user ? 403 : 401,
    });
  }
  const status = req.nextUrl.searchParams.get("status");
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const where: string[] = ["pa.provider LIKE 'paymob%'"];
  const args: string[] = [];
  if (status) { where.push("pa.status = ?"); args.push(status); }
  if (from) { where.push("pa.created_at >= ?"); args.push(from); }
  if (to) { where.push("pa.created_at <= ?"); args.push(to); }
  const db = getDb();
  const rows = toPlain<Array<Record<string, unknown>>>(
    db.prepare(
      `SELECT pa.id, pa.order_id, o.order_number, pa.provider, pa.amount_minor, pa.currency,
              pa.status, pa.provider_reference, pa.failure_reason, pa.created_at
       FROM payment_attempts pa JOIN orders o ON o.id = pa.order_id
       WHERE ${where.join(" AND ")} ORDER BY pa.created_at DESC LIMIT 200`
    ).all(...args)
  );
  return NextResponse.json({ payments: rows ?? [], testMode: process.env.PAYMOB_MODE !== "live" });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: PAYMENT_REFRESH_TABLES });
}
