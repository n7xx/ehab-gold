import { get } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Display proxy for private Vercel Blob product images.
 * Only Blob delivery hosts are allowed (no open proxy / SSRF). The SDK
 * authenticates server-side with BLOB_READ_WRITE_TOKEN; it never reaches
 * the browser.
 */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ code: "BAD_URL" }, { status: 400 });
  }
  const isPrivate = target.hostname.endsWith(".private.blob.vercel-storage.com");
  const isPublic = target.hostname.endsWith(".public.blob.vercel-storage.com");
  if (target.protocol !== "https:" || (!isPrivate && !isPublic)) {
    return NextResponse.json({ code: "BAD_URL" }, { status: 400 });
  }
  if (isPrivate && !process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ code: "IMAGE_NOT_FOUND" }, { status: 404 });
  }
  const result = await get(target.toString(), {
    access: isPrivate ? "private" : "public",
  }).catch(() => null);
  if (!result || result.statusCode !== 200 || !result.stream) {
    return NextResponse.json({ code: "IMAGE_NOT_FOUND" }, { status: 404 });
  }
  return new NextResponse(result.stream, {
    status: 200,
    headers: {
      "Content-Type": result.blob.contentType ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
