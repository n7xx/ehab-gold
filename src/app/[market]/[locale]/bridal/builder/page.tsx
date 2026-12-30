import { generateBridalSuggestions, queryCatalog } from "@/lib/store-service";
import { getLocale, getMarket } from "@/lib/format";
import { BridalBuilderClient } from "@/components/BridalBuilderClient";
import { refreshCatalogTables } from "@/lib/pg-sync";

export const dynamic = "force-dynamic";

export default async function BridalBuilderPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market, locale } = await params;
  const m = getMarket(market);
  const loc = getLocale(locale);
  await refreshCatalogTables();
  const catalog = queryCatalog({ market: m.code, availability: "in_stock", limit: 120 }).items;
  const initialSuggestions = generateBridalSuggestions({
    budgetMinor: 100000 * 100,
    priorities: ["bands", "rings", "necklaces", "earrings", "bracelets"],
    taste: "classic",
  });

  return (
    <BridalBuilderClient
      initialCatalog={catalog}
      initialSuggestions={initialSuggestions}
      marketCode={m.code}
      locale={loc}
    />
  );
}
