/**
 * Login accepts either an email address or a staff username.
 * The bootstrapped administrator account is stored with the internal
 * address `<username>@ehabgold.local`, so a bare username also resolves
 * to that internal address. The route additionally matches staff
 * usernames stored in full_name, restricted to non-customer roles.
 */
export function normalizeLoginIdentifier(raw: string): string {
  return raw.trim().toLowerCase();
}

export function loginIdentifierCandidates(raw: string): string[] {
  const identifier = normalizeLoginIdentifier(raw);
  if (!identifier) return [];
  if (identifier.includes("@")) return [identifier];
  return [identifier, `${identifier}@ehabgold.local`];
}
