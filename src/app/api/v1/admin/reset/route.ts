import { NextResponse } from "next/server";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { runSeed } from "@/lib/seed";

export async function POST() {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") {
    return NextResponse.json({ code: "RESET_DISABLED_IN_PROD" }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!canPerformRole(user, ["admin"])) {
    return NextResponse.json(requireAuthError(user ? "FORBIDDEN" : "UNAUTHORIZED"), { status: user ? 403 : 401 });
  }
  const res = runSeed({ forceReset: true });
  return NextResponse.json({ ok: true, ...res });
}
