import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createBookingAtomic } from "@/lib/store-service";
import { getDb, toPlain, toPlainList } from "@/lib/db";
import { generateOwnerToken, getOwnerToken, getSessionUser, OWNER_COOKIE } from "@/lib/auth";
import { stripSecrets } from "@/lib/security";
import { durableMutation, durableRead, flushPostgresNow } from "@/lib/pg-sync";
import { appBaseUrl } from "@/lib/email/smtp-config";
import { deliverEmail, enqueueEmail } from "@/lib/email/outbox";
import { normalizeEmailLocale } from "@/lib/email/templates";

const BookingSchema = z.object({
  branchId: z.string().default("seyouf"),
  serviceType: z.enum(["general_visit", "piece_tryon", "bridal_tryon", "deposit_hold", "order_pickup", "sizing_service"]),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotTime: z.string().regex(/^\d{2}:\d{2}$/),
  contactName: z.string().min(2).max(100),
  contactPhone: z.string().min(8).max(24),
  attendees: z.number().int().min(1).max(8).default(1),
  notes: z.string().max(400).optional(),
  contactEmail: z.string().email().optional().or(z.literal("")),
  locale: z.enum(["ar", "en"]).optional(),
  items: z.array(z.object({ productId: z.string(), variantId: z.string().optional(), unitId: z.string().optional(), titleAr: z.string().optional() })).optional(),
});

async function GET_handler() {
  const owner = await getOwnerToken();
  const user = await getSessionUser();
  if (!owner && !user) return NextResponse.json({ bookings: [] });
  const db = getDb();
  const list = toPlainList<Record<string, unknown>>(
    db
      .prepare(
        `SELECT b.*, br.name_ar as branch_name_ar, br.name_en as branch_name_en
         FROM bookings b
         JOIN branches br ON br.id = b.branch_id
         WHERE b.owner_token = ? OR (b.user_id IS NOT NULL AND b.user_id = ?)
         ORDER BY b.created_at DESC`
      )
      .all(owner || "", user?.id ?? "__none__")
  ).map((b) => ({ ...stripSecrets(b), items: JSON.parse(String(b.items_json || "[]")) }));
  return NextResponse.json({ bookings: list });
}

async function POST_handler(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", details: parsed.error.flatten() }, { status: 422 });
  }
  let owner = await getOwnerToken();
  let setCookie = false;
  if (!owner) {
    owner = generateOwnerToken();
    setCookie = true;
  }
  const user = await getSessionUser();
  const { contactEmail, locale: bodyLocale, ...bookingData } = parsed.data;
  const resData = createBookingAtomic({
    ownerToken: owner,
    userId: user?.id ?? null,
    ...bookingData,
  });
  if (!resData.ok) {
    return NextResponse.json(resData, { status: 409 });
  }
  // Transactional email (best effort, deduped per booking).
  const emailTo = contactEmail || user?.email || "";
  if (emailTo) {
    const locale = normalizeEmailLocale(bodyLocale ?? user?.locale);
    const branch = toPlain<{ name_ar: string; name_en: string }>(
      getDb()
        .prepare(
          `SELECT br.name_ar, br.name_en FROM bookings b
           JOIN branches br ON br.id = b.branch_id WHERE b.id = ?`,
        )
        .get(resData.id),
    );
    const queued = enqueueEmail({
      to: emailTo,
      template: "booking_confirmation",
      locale,
      userId: user?.id ?? null,
      dedupeKey: `booking:${resData.id}`,
      data: {
        fullName: parsed.data.contactName,
        bookingNumber: resData.bookingNumber,
        slotDate: parsed.data.slotDate,
        slotTime: parsed.data.slotTime,
        branchName: branch ? (locale === "ar" ? branch.name_ar : branch.name_en) : undefined,
        accountUrl: `${appBaseUrl()}/eg/${locale}/account`,
      },
    });
    await flushPostgresNow().catch(() => undefined);
    if (queued) await deliverEmail(queued.id);
  }
  const res = NextResponse.json(resData, { status: 201 });
  if (setCookie) {
    res.cookies.set(OWNER_COOKIE, owner, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

export async function GET(...args: Parameters<typeof GET_handler>) {
  return durableRead(() => GET_handler(...args));
}

export async function POST(...args: Parameters<typeof POST_handler>) {
  return durableMutation(() => POST_handler(...args));
}
