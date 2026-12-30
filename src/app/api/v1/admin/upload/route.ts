import { NextRequest, NextResponse } from "next/server";
import { writeAudit } from "@/lib/db";
import { requireAuthError } from "@/lib/auth";
import { requireAdminRole } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

/**
 * Persistent product image upload via Vercel Blob.
 * The connected store is private, so uploads use access=private and the
 * storefront displays them through /api/v1/images, which fetches the blob
 * server-side with the token. The token never reaches the browser.
 */
async function POST_handler(req: NextRequest) {
  const user = await requireAdminRole(req, ["admin", "inventory", "content"]);
  if (!user) return NextResponse.json(requireAuthError("UNAUTHORIZED"), { status: 401 });
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return NextResponse.json({ code: "BLOB_NOT_CONFIGURED", messageAr: "تخزين الصور الدائم غير مضبوط بعد." }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !ALLOWED.has(file.type) || file.size === 0 || file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ code: "BAD_FILE", messageAr: "اختر صورة JPG أو PNG أو WebP حتى 8MB." }, { status: 400 });
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "image.jpg";
  const pathname = `products/${Date.now()}-${safeName}`;
  const access = process.env.BLOB_ACCESS === "public" ? "public" : "private";
  const r = await fetch(`https://blob.vercel-storage.com/?pathname=${encodeURIComponent(pathname)}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      access,
      "x-content-type": file.type,
      "x-add-random-suffix": "1",
      "x-api-version": "10",
    },
    body: Buffer.from(await file.arrayBuffer()),
  });
  const j = (await r.json().catch(() => ({}))) as { url?: string; pathname?: string; error?: unknown };
  if (!r.ok || !j.url) {
    console.error("blob upload failed", r.status, JSON.stringify(j).slice(0, 300));
    return NextResponse.json({ code: "UPLOAD_FAILED", messageAr: "تعذر رفع الصورة إلى التخزين الدائم." }, { status: 502 });
  }
  const displayUrl = access === "public"
    ? j.url
    : `/api/v1/images?u=${encodeURIComponent(j.url)}`;
  writeAudit({
    actorId: user.id, actorRole: user.role, action: "PRODUCT_IMAGE_UPLOADED",
    entityType: "blob", entityId: j.pathname ?? pathname,
    after: { pathname: j.pathname ?? pathname, size: file.size, type: file.type, access },
  });
  return NextResponse.json({ ok: true, url: displayUrl, blobUrl: j.url, pathname: j.pathname ?? pathname });
}

export async function POST(req: NextRequest) {
  // Blob upload itself is the durable write; the audit row flushes with the
  // next durable boundary. Wrap so the audit log reaches Neon too.
  const { durableMutation } = await import("@/lib/pg-sync");
  return durableMutation(() => POST_handler(req));
}
