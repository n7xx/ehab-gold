import { NextRequest, NextResponse } from "next/server";
import { getBranchSlots } from "@/lib/store-service";
import { getCairoDateString } from "@/lib/format";
import { durableRead } from "@/lib/pg-sync";

async function GET_handler(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const date = req.nextUrl.searchParams.get("date") || getCairoDateString(new Date(Date.now() + 86400000));
  const slots = getBranchSlots(id, date);
  return NextResponse.json({ branchId: id, date, timezone: "Africa/Cairo", slots });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}
