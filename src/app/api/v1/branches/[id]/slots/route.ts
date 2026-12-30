import { NextRequest, NextResponse } from "next/server";
import { getBranchSlots } from "@/lib/store-service";
import { nextDateString } from "@/lib/ux-integrity";
import { getCairoDateString } from "@/lib/format";
import { durableRead } from "@/lib/pg-sync";

async function GET_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const date = req.nextUrl.searchParams.get("date") || getCairoDateString(new Date(Date.now() + 86400000));
  const slots = getBranchSlots(id, date);
  // UX-023: when today is over, tell the client the next date that has a
  // bookable slot instead of leaving a grid of dead times.
  let nextAvailableDate: string | null = null;
  if (!slots.some((slot) => slot.available)) {
    let cursor = date;
    for (let i = 0; i < 14 && !nextAvailableDate; i++) {
      cursor = nextDateString(cursor);
      if (getBranchSlots(id, cursor).some((slot) => slot.available)) nextAvailableDate = cursor;
    }
  }
  return NextResponse.json({ branchId: id, date, timezone: "Africa/Cairo", slots, nextAvailableDate });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
