import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, nowIso } from "@/lib/db";
import { durableMutation } from "@/lib/pg-sync";

const AlertSchema = z.object({
  type: z.enum(["price", "stock"]),
  contact: z.string().min(5).max(120),
  karat: z.number().optional(),
  direction: z.enum(["below", "above"]).optional(),
  thresholdEgp: z.number().optional(),
  productId: z.string().optional(),
  variantId: z.string().optional(),
  channel: z.enum(["whatsapp", "email", "sms"]).default("whatsapp"),
});

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = AlertSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR" }, { status: 422 });
  const db = getDb();
  if (parsed.data.type === "price") {
    db.prepare(
      "INSERT INTO price_alerts (id, contact, channel, karat, direction, threshold_minor, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
    ).run(newId("pal"), parsed.data.contact, parsed.data.channel, parsed.data.karat ?? 21, parsed.data.direction ?? "below", Math.round((parsed.data.thresholdEgp ?? 3900) * 100), nowIso());
  } else {
    db.prepare(
      "INSERT INTO stock_alerts (id, product_id, variant_id, contact, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(newId("sal"), parsed.data.productId ?? "", parsed.data.variantId ?? null, parsed.data.contact, nowIso());
  }
  return NextResponse.json({ ok: true, notice: "تنبيه غير ملزم سعريًا • تجريبي" }, { status: 201 });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
