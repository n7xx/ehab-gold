import { getShareView } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { ShareViewClient } from "@/components/ShareViewClient";

export const dynamic = "force-dynamic";

export default async function SharePage({
  params,
}: {
  params: Promise<{ market: string; locale: string; token: string }>;
}) {
  const { market, locale, token } = await params;
  const m = getMarket(market);
  const loc = getLocale(locale);
  const view = getShareView(token);
  return <ShareViewClient token={token} view={view} marketCode={m.code} locale={loc} />;
}
