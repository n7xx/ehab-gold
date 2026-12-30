import { NextResponse, type NextRequest } from "next/server";

/**
 * Egypt is the only market. Reject any other market/locale segment before
 * rendering so /sa/* (and any other market) is a real HTTP 404, not a
 * streamed 200 shell around the not-found page.
 */
export function proxy(request: NextRequest) {
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  if (segments.length >= 2) {
    const [market, locale] = segments;
    if (market !== "eg" || (locale !== "ar" && locale !== "en")) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  }
  const locale = segments[0] === "eg" && segments[1] === "en" ? "en" : "ar";
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-ehab-locale", locale);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!api|admin|images|fonts|_next/static|_next/image|.*\\..*).*)"],
};
