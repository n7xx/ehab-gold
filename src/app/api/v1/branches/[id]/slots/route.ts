import { NextRequest, NextResponse } from "next/server";
import { getBranchSlots } from "@/lib/store-service";
import { getCairoDateString } from "@/lib/format";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const date = req.nextUrl.searchParams.get("date") || getCairoDateString(new Date(Date.now() + 86400000));
  const slots = getBranchSlots(id, date);
  return NextResponse.json({ branchId: id, date, timezone: "Africa/Cairo", slots });
}
