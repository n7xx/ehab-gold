import { NextResponse } from "next/server";
import { getDb, toPlainList } from "@/lib/db";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { getActiveRateSnapshot, getSetting } from "@/lib/store-service";
import { CATALOG_REFRESH_TABLES, PAYMENT_REFRESH_TABLES, durableRead } from "@/lib/pg-sync";

async function GET_handler() {
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin", "sales", "pricing", "inventory", "finance", "content", "support"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), { status: user ? 403 : 401 });
  }
  const db = getDb();
  const rate = getActiveRateSnapshot();
  const paused = getSetting<boolean>("rates_paused", false);

  const ordersCount = (db.prepare("SELECT COUNT(*) as c FROM orders").get() as { c: number }).c;
  const paidOrders = toPlainList<{ total_minor: number; remaining_due_minor: number }>(
    db.prepare("SELECT total_minor, remaining_due_minor FROM orders WHERE payment_status = 'captured'").all()
  );
  const netSalesMinor = paidOrders.reduce((a, o) => a + o.total_minor, 0);
  const pendingOrders = (db.prepare("SELECT COUNT(*) as c FROM orders WHERE payment_status IN ('pending','needs_review')").get() as { c: number }).c;
  const bookingsCount = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status IN ('confirmed','checked_in')").get() as { c: number }).c;
  const convertedBookings = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE converted_order_id IS NOT NULL").get() as { c: number }).c;
  const productsCount = (db.prepare("SELECT COUNT(*) as c FROM products").get() as { c: number }).c;
  const availableUnits = (db.prepare("SELECT COUNT(*) as c FROM inventory_units WHERE status = 'available'").get() as { c: number }).c;
  const serviceReqs = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, request_number, request_type, contact_name, contact_phone, status, created_at FROM service_requests ORDER BY created_at DESC LIMIT 20").all()
  );
  const recentOrders = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, order_number, status, payment_status, total_minor, deposit_applied_minor, remaining_due_minor, invoice_number, source_channel, contact_name, created_at FROM orders ORDER BY created_at DESC LIMIT 25").all()
  );
  const recentBookings = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, booking_number, service_type, slot_date, slot_time, status, deposit_minor, deposit_status, contact_name, contact_phone, items_json, converted_order_id FROM bookings ORDER BY slot_date ASC, slot_time ASC LIMIT 30").all()
  ).map((b) => ({ ...b, items: JSON.parse(String(b.items_json || "[]")) }));
  const auditLogs = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, actor_role, branch_id, action, entity_type, entity_id, reason, created_at FROM audit_log ORDER BY created_at DESC LIMIT 40").all()
  );
  const proposals = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT * FROM rate_proposals ORDER BY created_at DESC LIMIT 15").all()
  );
  const units = toPlainList<Record<string, unknown>>(
    db.prepare(
      `SELECT u.id, u.unit_code, u.status, u.quantity, u.gross_micro_grams, u.certificate_code,
              b.name_ar as branch_ar, p.name_ar as product_ar, v.sku, v.karat
       FROM inventory_units u
       JOIN branches b ON b.id = u.branch_id
       JOIN products p ON p.id = u.product_id
       JOIN variants v ON v.id = u.variant_id
       ORDER BY u.status ASC, p.sku_prefix ASC LIMIT 60`
    ).all()
  );
  const outboxCount = (db.prepare("SELECT COUNT(*) as c FROM outbox_events WHERE status = 'pending'").get() as { c: number }).c;

  return NextResponse.json({
    user,
    kpis: {
      netSalesMinor,
      paidOrdersCount: paidOrders.length,
      ordersCount,
      pendingOrders,
      bookingsCount,
      convertedBookings,
      productsCount,
      availableUnits,
      outboxCount,
    },
    rate,
    paused,
    recentOrders,
    recentBookings,
    proposals,
    units,
    serviceReqs,
    auditLogs,
  });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: [...new Set([...CATALOG_REFRESH_TABLES, ...PAYMENT_REFRESH_TABLES, 'bookings', 'audit_log', 'rate_proposals', 'users', 'sessions'])] });
}
