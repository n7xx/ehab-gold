const INTERNAL_TEST_PATTERN = /(^|[-_\s])(test|t34|qa|synthetic|demo)([-_\s]|$)/i;

export function isInternalTestProduct(product: {
  slug?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
  sku_prefix?: string | null;
}) {
  return [product.slug, product.name_ar, product.name_en, product.sku_prefix]
    .filter(Boolean)
    .some((value) => INTERNAL_TEST_PATTERN.test(String(value)));
}

export function cleanPublicAnnouncement(value: string) {
  const text = value.trim();
  if (!text || INTERNAL_TEST_PATTERN.test(text)) return "";
  return text;
}

export const PRESENTATION_NOTICE_AR = "نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية";
export const PRESENTATION_NOTICE_EN = "Demonstration preview — no real payments are collected";
