import { redirect } from "next/navigation";

export default async function BridalIndexPage({
  params,
}: {
  params: Promise<{ market: string; locale: string }>;
}) {
  const { market, locale } = await params;
  redirect(`/${market}/${locale}/bridal/builder`);
}
