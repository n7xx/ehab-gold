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
    return NextResponse.json(
      { code: "VALIDATION_ERROR", messageAr: "راجع الاسم ورقم الهاتف وحاول تاني.", messageEn: "Check the name and phone and try again." },
      { status: 422 }
    );
  }
  // UX-088/T23 server-side mirror of the form rules: never trust the client.
  const payload = parsed.data.payload as Record<string, unknown>;
  const bad = (ar: string, en: string) =>
    NextResponse.json({ code: "VALIDATION_ERROR", messageAr: ar, messageEn: en }, { status: 422 });
  const phoneDigits = parsed.data.contactPhone.replace(/[\s\-()]/g, "");
  if (!/^\+?\d{8,15}$/.test(phoneDigits)) return bad("رقم الهاتف غير صالح.", "Invalid phone number.");
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "string" && value.length > 1500) return bad("فيه نص أطول من المسموح.", "A field is too long.");
    if (/card|cvv|password|otp/i.test(key)) return bad("لا ترسل بيانات دفع أو كلمات مرور هنا.", "Do not send payment details or passwords here.");
  }
  if (payload.karat !== undefined && payload.karat !== "" && payload.karat !== "unknown"
      && ![24, 21, 18, 14].includes(Number(payload.karat))) {
    return bad("العيار غير صالح. اختار 24 أو 21 أو 18 أو 14 أو مش متأكد.", "Invalid karat. Choose 24, 21, 18, 14, or not sure.");
  }
  if (payload.budget_minor !== undefined && payload.budget_minor !== "") {
    const minor = Number(payload.budget_minor);
    if (!Number.isInteger(minor) || minor <= 0) return bad("الميزانية لازم تكون أكبر من صفر.", "Budget must be above zero.");
  }
  if (payload.weight_grams !== undefined && payload.weight_grams !== "") {
    const grams = Number(payload.weight_grams);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) return bad("الوزن لازم يكون أكبر من صفر.", "Weight must be above zero.");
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
      sku: string;
      variant_label_ar: string;
      variant_label_en: string;
    }>(
      getDb()
        .prepare(
          `SELECT u.unit_code, u.gross_micro_grams, u.non_gold_micro_grams, u.weighed_at, u.certificate_code,
                  v.karat, v.sku, v.label_ar AS variant_label_ar, v.label_en AS variant_label_en, p.name_ar, p.name_en
           FROM inventory_units u
           JOIN variants v ON v.id = u.variant_id
           JOIN products p ON p.id = u.product_id
           WHERE UPPER(u.certificate_code) = UPPER(?) LIMIT 1`
        )
        .get(cert.trim())
    );
    if (!unit) {
      return NextResponse.json({ found: false, messageAr: "رمز الشهادة غير موجود أو غير ساري. راجعه حرفيًا من بطاقة القطعة، ولو الشهادة من فرع آخر تواصل مع الفرع.", messageEn: "Certificate code not found or no longer valid. Check it exactly as printed on the piece card, or contact the branch." }, { status: 404 });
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
      sku: unit.sku,
      variantLabelAr: unit.variant_label_ar,
      variantLabelEn: unit.variant_label_en,
      demo: /demo/i.test(unit.certificate_code),
      issuer: "قصر مجوهرات إيهاب وأخواته — سجل تجريبي",
      issuerEn: "Ehab Gold Palace — demo record",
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
