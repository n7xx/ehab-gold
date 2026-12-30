import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Display proxy for private Vercel Blob product images.
 * Only blob delivery hosts are allowed (no open proxy / SSRF), and the
 * read-write token stays server-side.
 */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ code: "BAD_URL" }, { status: 400 });
  }
  const hostOk =
    target.protocol === "https:" &&
    (target.hostname.endsWith(".private.blob.vercel-storage.com") ||
      target.hostname.endsWith(".public.blob.vercel-storage.com"));
  if (!hostOk) return NextResponse.json({ code: "BAD_URL" }, { status: 400 });
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const r = await fetch(target.toString(), {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  }).catch(() => null);
  if (!r || !r.ok || !r.body) {
    return NextResponse.json({ code: "IMAGE_NOT_FOUND" }, { status: 404 });
  }
  return new NextResponse(r.body, {
    status: 200,
    headers: {
      "Content-Type": r.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
