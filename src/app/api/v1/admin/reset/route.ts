import { NextResponse } from "next/server";
import { canPerformRole, getSessionUser, requireAuthError } from "@/lib/auth";
import { runSeed } from "@/lib/seed";
import { durableMutation } from "@/lib/pg-sync";

async function POST_handler() {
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

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
