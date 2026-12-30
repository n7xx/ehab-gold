import { NextRequest } from "next/server";
import { canPerformRole, getSessionUser, type SessionUser, type UserRole } from "./auth";
import { assertSameOrigin } from "./security";

/** Same-origin + RBAC guard shared by admin catalog/settings routes. */
export async function requireAdminRole(
  req: NextRequest,
  roles: UserRole[],
): Promise<SessionUser | null> {
  if (!assertSameOrigin(req)) return null;
  const user = await getSessionUser();
  return canPerformRole(user, roles) ? user : null;
}

export function productSearchTokens(parts: Array<string | number | null | undefined>): string {
  return parts
    .filter((p) => p !== null && p !== undefined && String(p).trim() !== "")
    .join(" ")
    .toLowerCase();
}
