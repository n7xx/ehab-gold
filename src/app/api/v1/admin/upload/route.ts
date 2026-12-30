import { put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
import { writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { requireAdminRole } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

/**
 * Persistent product image upload via the official Vercel Blob SDK.
 * The connected store is private. A hand-written REST request previously
 * sent an `access` header the Blob API does not recognize, so it defaulted
 * to public and was rejected by the private store. The SDK sends the
 * correct private-access request; storefront display goes through the
 * authenticated server-side /api/v1/images proxy.
 */
async function POST_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { code: "BLOB_NOT_CONFIGURED", messageAr: "تخزين الصور الدائم غير مضبوط بعد." },
      { status: 503 },
    );
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !ALLOWED.has(file.type) || file.size === 0 || file.size > 8 * 1024 * 1024) {
    return NextResponse.json(
      { code: "BAD_FILE", messageAr: "اختر صورة JPG أو PNG أو WebP حتى 8MB." },
      { status: 400 },
    );
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "image.jpg";
  const pathname = `products/${Date.now()}-${safeName}`;
  let blob;
  try {
    blob = await put(pathname, file, {
      access: "private",
      addRandomSuffix: true,
      contentType: file.type,
    });
  } catch (err) {
    console.error("blob upload failed", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json(
      { code: "UPLOAD_FAILED", messageAr: "تعذر رفع الصورة إلى التخزين الدائم." },
      { status: 502 },
    );
  }
  const displayUrl = `/api/v1/images?u=${encodeURIComponent(blob.url)}`;
  writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "PRODUCT_IMAGE_UPLOADED",
    entityType: "blob",
    entityId: blob.pathname,
    after: { pathname: blob.pathname, size: file.size, type: file.type, access: "private" },
  });
  return NextResponse.json({ ok: true, url: displayUrl, blobUrl: blob.url, pathname: blob.pathname });
}

export async function POST(req: NextRequest) {
  // Blob upload itself is the durable write; wrap so the audit row also
  // flushes to Neon before success returns.
  const { durableMutation } = await import("@/lib/pg-sync");
  return durableMutation(() => POST_handler(req));
}
