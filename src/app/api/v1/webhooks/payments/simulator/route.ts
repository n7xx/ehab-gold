import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { processPaymentWebhook } from "@/lib/store-service";

const WebhookSchema = z.object({
  providerEventId: z.string().min(3),
  orderId: z.string().min(3),
  attemptId: z.string().optional(),
  eventType: z.enum(["payment.captured", "payment.failed", "payment.pending", "payment.cancelled"]),
  amountMinor: z.number().int().min(0),
  currency: z.string().default("EGP"),
});

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") {
    return NextResponse.json({ code: "SIMULATOR_DISABLED_IN_PROD" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = WebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  try {
    const result = processPaymentWebhook({ provider: "simulator", ...parsed.data });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ code: "WEBHOOK_ERROR", message: err instanceof Error ? err.message : "Error" }, { status: 400 });
  }
}
