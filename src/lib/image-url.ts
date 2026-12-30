/**
 * Private Blob images are served through our authenticated server proxy.
 * Next's optimizer cannot fetch that proxy reliably (it does not forward
 * the request context and treats the query-string source as a local image),
 * so those sources must bypass optimization and load the proxy directly.
 * The proxy itself still restricts targets to Vercel Blob hosts and keeps
 * BLOB_READ_WRITE_TOKEN server-side.
 */
export function isBlobProxyImage(src: unknown): boolean {
  return typeof src === "string" && src.startsWith("/api/v1/images?");
}
