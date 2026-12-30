import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso, toPlain } from "@/lib/db";
import { getOwnerToken } from "@/lib/auth";
import { durableMutation, durableRead } from "@/lib/pg-sync";

const ReqSchema = z.object({
  requestType: z.enum(["custom", "repair", "exchange", "sell_gold", "corporate", "consultation", "contact", "return"]),
  contactName: z.string().min(2).max(120),
  contactPhone: z.string().min(6).max(24),
  payload: z.record(z.string(), z.unknown()).default({}),
});

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = ReqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  const owner = await getOwnerToken();
  const id = newId("srv");
  const num = `SR-${parsed.data.requestType.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`;
  getDb().prepare(
    `INSERT INTO service_requests (id, request_number, request_type, owner_token, contact_name, contact_phone, payload_json, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'received', ?)`
  ).run(id, num, parsed.data.requestType, owner || null, parsed.data.contactName, parsed.data.contactPhone, JSON.stringify(parsed.data.payload), nowIso());
  return NextResponse.json({ ok: true, id, requestNumber: num, status: "received" }, { status: 201 });
}

async function GET_handler(req: NextRequest) {
  const cert = req.nextUrl.searchParams.get("certificate");
  if (cert) {
    const unit = toPlain<{
      unit_code: string;
      gross_micro_grams: number;
      non_gold_micro_grams: number;
      karat: number;
      name_ar: string;
      name_en: string;
      weighed_at: string;
      certificate_code: string;
    }>(
      getDb()
        .prepare(
          `SELECT u.unit_code, u.gross_micro_grams, u.non_gold_micro_grams, u.weighed_at, u.certificate_code,
                  v.karat, p.name_ar, p.name_en
           FROM inventory_units u
           JOIN variants v ON v.id = u.variant_id
           JOIN products p ON p.id = u.product_id
           WHERE UPPER(u.certificate_code) = UPPER(?) LIMIT 1`
        )
        .get(cert.trim())
    );
    if (!unit) {
      return NextResponse.json({ found: false, messageAr: "رمز الشهادة غير موجود. تأكد من إدخاله بشكل صحيح." }, { status: 404 });
    }
    // Never expose owner identity or internal storage location!
    return NextResponse.json({
      found: true,
      certificateCode: unit.certificate_code,
      karat: unit.karat,
      grossGrams: unit.gross_micro_grams / 1000,
      billableGrams: (unit.gross_micro_grams - unit.non_gold_micro_grams) / 1000,
      itemNameAr: unit.name_ar,
      itemNameEn: unit.name_en,
      verifiedAt: unit.weighed_at,
      issuer: "قصر مجوهرات إيهاب وأخواته — سجل تجريبي",
    });
  }
  return NextResponse.json({ ok: true });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
