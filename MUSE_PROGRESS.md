# MUSE_PROGRESS — Ehab Gold 45 tasks

آخر تحديث: 2026-12-29 (بداية التنفيذ). الفرع: production/ehab-gold-upgrade. آخر كوميت معروف عند البداية: 1b3dd7f.
الحالات: TODO / DOING / VERIFIED / BLOCKED. لا VERIFIED من غير دليل مذكور.

| ID | المهمة | الحالة | الصفحات | الملفات | الدليل | الاختبارات | بلوكر |
|---|---|---|---|---|---|---|---|
| T01 | Inventory all routes | VERIFIED | كل المسارات | ROUTES.md | جرد 84 صف جدول + إصلاح sitemap/soft-404 | typecheck |  |
| T02 | Review all 15 screenshots | VERIFIED | S01-S15 | SCREENSHOTS_MAP.md | خريطة موثقة مع حدود صريحة | قراءة تقارير | صور أصلية غير متاحة كملفات |
| T03 | Walk through store as customer | TODO | | | | | |
| T04 | Capture baseline | TODO | | | | | |
| T05 | Art-direct three screens | TODO | | | | | |
| T06 | Install brand fonts | TODO | | | | | |
| T07 | Correct sizing globally | DOING | كل الصفحات | globals.css | sizing tokens clamp | typecheck |  |
| T08 | Refine color and components | DOING | كل الصفحات | globals.css | حالات focus/disabled/error/empty | typecheck |  |
| T09 | Brand every browser surface | TODO | | | | | |
| T10 | Asset inventory | VERIFIED | public | ASSETS.md | 32 ملف 5886KB | فحص أبعاد | حقوق صور حقيقية مالك |
| T11 | Reframe campaigns | TODO | | | | | |
| T12 | Normalize catalog photography | TODO | | | | | |
| T13 | Improve detail galleries | TODO | | | | | |
| T14 | Optimize delivery | DOING | صور | public/images | ضغط JPG من 5792 إلى 2491KB محليا | قياس حجم | رفع ثنائي عبر snapshot غير مضمون |
| T15 | Header and mobile navigation | TODO | | | | | |
| T16 | Homepage | TODO | | | | | |
| T17 | Category and collection pages | TODO | | | | | |
| T18 | Search | DOING | search | search/page.tsx, store-service.ts | إصلاح NaN سقف + لون/توفر/فرع + وزن ±20% | tests 15/15 |  |
| T19 | Cards quick view wishlist comparison | TODO | | | | | |
| T20 | Remaining content pages | TODO | | | | | |
| T21 | Product decision panel | DOING | products | ProductDetailClient, globals.css | sticky bar موبايل | typecheck | تحقق بصري قادم |
| T22 | Real jewelry sizing | TODO | | | | | |
| T23 | Price confidence | TODO | | | | | |
| T24 | Bag and cart | DOING | cart | CartDrawer.tsx, StoreProvider | drawer + undo + Escape | typecheck | تحقق بصري قادم |
| T25 | Checkout | DOING | checkout | checkout/page.tsx | أخطاء inline + autocomplete | typecheck |  |
| T26 | Payment and recovery | TODO | | | | | |
| T27 | Order confirmation | DOING | confirmation | confirmation/page.tsx | فحص ملكية owner/staff | typecheck |  |
| T28 | Bridal builder | TODO | | | | | |
| T29 | Booking | TODO | | | | | |
| T30 | Customer area | TODO | | | | | |
| T31 | Verify market data | TODO | | | | | |
| T32 | Gold prices and calculations | TODO | | | | | |
| T33 | Validate quotations | TODO | | | | | |
| T34 | Persistence and inventory | BLOCKED |  |  |  |  | PostgreSQL دائم وبيانات اتصال مالك |
| T35 | Admin access | TODO | | | | | |
| T36 | Admin workflows | TODO | | | | | |
| T37 | Backend speed | TODO | | | | | |
| T38 | Production safeguards | TODO | | | | | |
| T39 | Motion and accessibility | TODO | | | | | |
| T40 | Full responsive sweep | TODO | | | | | |
| T41 | SEO | DOING | products, sitemap | products page, sitemap.ts | metadata + JSON-LD + إصلاح branches | typecheck |  |
| T42 | Lighthouse and speed | TODO | | | | | |
| T43 | Release checks | TODO | | | | | |
| T44 | GitHub and Vercel | TODO | | | | | |
| T45 | Final visual review and handover | TODO | | | | | |

## سجل الدفعات

- بدء التنفيذ: جرد مسارات وخريطة صور وفحص فجوات بالتوازي مع فحص المكونات.
- دفعة 1: ROUTES/SCREENSHOTS_MAP/ASSETS، إصلاح sitemap وsoft-404 وملكية تأكيد الطلب، sizing tokens وحالات مكونات، metadata منتج JSON-LD، أخطاء checkout inline، cart drawer مع undo، sticky شراء موبايل، إصلاح بحث NaN وفلاتر ووزن، ضغط صور محلي، صفحات not-found/loading/error.

## بلوكرات مالك معروفة من السياق

- قاعدة PostgreSQL دائمة وبيانات اتصالها (T34).
- بوابة دفع حقيقية وبياناتها وسياسات الاسترداد (T26 جزئيا).
- بيانات فروع وصور منتجات حقيقية معتمدة (T10/T12/T20 جزئيا).
- مصدر ذهب مرخص ثان أو اتفاق iSagha (T31 جزئيا). Gramaty شغال حاليا.
- صلاحية Workflows في GitHub App لرفع CI (T43/T44 جزئيا).

المهمة التالية: T01
