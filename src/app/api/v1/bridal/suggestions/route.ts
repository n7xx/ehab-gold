import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateBridalSuggestions } from "@/lib/store-service";
import { durableMutation } from "@/lib/pg-sync";
import { getFreshRateSnapshot } from "@/services/gold/price-refresh";

const Schema = z.object({
  budgetEgp: z.number().min(5000).max(5000000),
  priorities: z.array(z.enum(["bands", "rings", "necklaces", "earrings", "bracelets", "bangles"])).min(1),
  taste: z.string().optional(),
  pinnedProductIds: z.record(z.string(), z.string()).optional(),
});

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  await getFreshRateSnapshot();
  const suggestions = generateBridalSuggestions({
    budgetMinor: Math.round(parsed.data.budgetEgp * 100),
    priorities: parsed.data.priorities,
    taste: parsed.data.taste,
    pinnedProductIds: parsed.data.pinnedProductIds,
  });
  return NextResponse.json({ suggestions });
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
