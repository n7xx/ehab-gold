import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { requireAdminRole } from "@/lib/admin-auth";
import { getSetting, setSetting } from "@/lib/store-service";
import { durableMutation, durableRead } from "@/lib/pg-sync";

/**
 * Whitelisted site settings only. Operational keys already consumed by the
 * pricing/quote engine (delivery, gift wrap, TTLs, deposit) plus public
 * announcement/contact text. Secrets and payment keys are never editable here.
 */
export const SITE_SETTINGS = {
  announcement_ar: { type: "text", fallback: "" },
  announcement_en: { type: "text", fallback: "" },
  contact_phone: { type: "text", fallback: "" },
  whatsapp_number: { type: "text", fallback: "" },
  contact_email: { type: "text", fallback: "" },
  delivery_flat_egp_minor: { type: "minor", fallback: 15000 },
  delivery_max_insured_minor: { type: "minor", fallback: 15000000 },
  gift_wrap_luxury_minor: { type: "minor", fallback: 25000 },
  engraving_fee_minor: { type: "minor", fallback: 0 },
  booking_deposit_minor: { type: "minor", fallback: 200000 },
  quote_ttl_seconds: { type: "seconds", fallback: 300 },
  hold_ttl_seconds: { type: "seconds", fallback: 600 },
} as const;

export type SiteSettingKey = keyof typeof SITE_SETTINGS;

const PatchSchema = z.object({
  settings: z.record(z.string(), z.union([z.string().max(500), z.number()])).refine(
    (obj) => Object.keys(obj).length > 0 && Object.keys(obj).every((k) => k in SITE_SETTINGS),
    "unknown setting key",
  ),
});

function readSettings() {
  const out: Record<string, unknown> = {};
  for (const [key, meta] of Object.entries(SITE_SETTINGS)) {
    out[key] = getSetting(key, meta.fallback);
  }
  return out;
}

async function GET_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "content", "pricing", "finance", "support"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  return NextResponse.json({ settings: readSettings() });
}

async function PATCH_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  const before = readSettings();
  for (const [key, raw] of Object.entries(parsed.data.settings)) {
    const meta = SITE_SETTINGS[key as SiteSettingKey];
    if (meta.type === "text") {
      if (typeof raw !== "string") return NextResponse.json({ code: "VALIDATION_ERROR", key }, { status: 422 });
      setSetting(key, raw.trim());
    } else {
      const num = typeof raw === "number" ? raw : Number(raw);
      const min = meta.type === "seconds" ? 30 : 0;
      const max = meta.type === "seconds" ? 86400 : 100_000_000;
      if (!Number.isFinite(num) || num < min || num > max) {
        return NextResponse.json({ code: "VALIDATION_ERROR", key }, { status: 422 });
      }
      setSetting(key, Math.round(num));
    }
  }
  const after = readSettings();
  writeAudit({ actorId: user.id, actorRole: user.role, action: "SITE_SETTINGS_UPDATED", entityType: "settings", entityId: "site", before, after });
  return NextResponse.json({ ok: true, settings: after });
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args), { refreshTables: ["settings"] });
}
export async function PATCH(...args: Parameters<typeof PATCH_handler>) {
  return durableMutation(() => PATCH_handler(...args), { refreshTables: ["settings"] });
}
