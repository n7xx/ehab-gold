import { NextRequest, NextResponse } from "next/server";
import { getDb, toPlain, toPlainList } from "@/lib/db";
import { getOwnerToken, getSessionUser } from "@/lib/auth";
import { stripSecrets } from "@/lib/security";
import { durableRead } from "@/lib/pg-sync";
import { cleanPublicBranchAddress } from "@/lib/presentation";

async function GET_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const order = toPlain<Record<string, unknown>>(
    db
      .prepare(
        `SELECT o.*, b.name_ar as branch_name_ar, b.name_en as branch_name_en, b.address_ar as branch_address_ar, b.address_en as branch_address_en
         FROM orders o JOIN branches b ON b.id = o.branch_id
         WHERE o.id = ? OR o.order_number = ? LIMIT 1`
      )
      .get(id, id)
  );
  if (!order) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  const owner = await getOwnerToken();
  const user = await getSessionUser();
  const phoneVerify = req.nextUrl.searchParams.get("phone")?.replace(/\s+/g, "");
  const orderPhone = String(order.contact_phone ?? "").replace(/\s+/g, "");

  const isOwner = owner && owner === order.owner_token;
  const isUserOwner = user && order.user_id && user.id === order.user_id;
  const isStaff = user && ["admin", "sales", "finance", "support", "inventory"].includes(user.role);
  const isPhoneMatch = phoneVerify && orderPhone.endsWith(phoneVerify.slice(-8));

  if (!isOwner && !isUserOwner && !isStaff && !isPhoneMatch) {
    return NextResponse.json(
      { code: "FORBIDDEN", messageAr: "لا يمكن عرض تفاصيل هذا الطلب بدون التحقق من الملكية.", messageEn: "Order ownership verification required." },
      { status: 403 }
    );
  }

  const lines = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT * FROM order_lines WHERE order_id = ?").all(String(order.id))
  );
  const attempts = toPlainList<Record<string, unknown>>(
    db.prepare("SELECT id, provider, amount_minor, currency, status, provider_reference, failure_reason, created_at FROM payment_attempts WHERE order_id = ? ORDER BY created_at DESC").all(String(order.id))
  );

  order.branch_address_ar = cleanPublicBranchAddress(String(order.branch_address_ar ?? ""), "ar");
  order.branch_address_en = cleanPublicBranchAddress(String(order.branch_address_en ?? ""), "en");
  return NextResponse.json({ order: stripSecrets(order), lines, paymentAttempts: attempts });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
