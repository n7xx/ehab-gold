import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
export const dynamic = "force-dynamic";
/** Persistent product image upload via Vercel Blob. 503 when not configured. */
export async function POST(req: NextRequest) {
  const user = await getSessionUser().catch(() => null);
  if (!user || !["admin", "inventory", "content"].includes(user.role)) {
    return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
  }
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return NextResponse.json({ code: "BLOB_NOT_CONFIGURED", messageAr: "تخزين الصور الدائم غير مضبوط بعد." }, { status: 503 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ code: "BAD_FILE" }, { status: 400 });
  }
  const name = `products/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const r = await fetch(`https://blob.vercel-storage.com/${name}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}`, "x-content-type": file.type, "x-api-version": "7" },
    body: Buffer.from(await file.arrayBuffer()),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) return NextResponse.json({ code: "UPLOAD_FAILED" }, { status: 502 });
  return NextResponse.json({ url: j.url, pathname: j.pathname ?? name });
}
