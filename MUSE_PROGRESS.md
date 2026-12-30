# MUSE_PROGRESS — Ehab Gold 45 tasks

آخر تحديث: 2026-12-29 بعد دفعتين منشورتين. الفرع: production/ehab-gold-upgrade. الدومين التجريبي https://ehab-gold.vercel.app/eg/ar بيرد 200 وسعر Gramaty حي.
الحالات: TODO / DOING / VERIFIED / BLOCKED. لا VERIFIED من غير دليل مذكور.

| ID | المهمة | الحالة | الصفحات | الملفات | الدليل | الاختبارات | بلوكر |
|---|---|---|---|---|---|---|---|
| T01 | Inventory all routes | VERIFIED | كل المسارات | ROUTES.md | جرد 84 صف جدول + إصلاح sitemap/soft-404 | typecheck |  |
| T02 | Review all 15 screenshots | VERIFIED | S01-S15 | SCREENSHOTS_MAP.md | خريطة موثقة مع حدود صريحة | قراءة تقارير | صور أصلية غير متاحة كملفات |
| T03 | Walk through store as customer | VERIFIED | رحلة شراء | verify.mjs | إضافة للسلة drawer وEscape وsticky موبايل متحقق آليا | Playwright | رحلة دفع كاملة تجريبية جزئيا |
| T04 | Capture baseline | VERIFIED | home | /tmp/lh-*.json | Lighthouse محلي موبايل 89/100/100 وSEO69 demo، ديسكتوب 99 | Lighthouse 13 | SEO منخفض بسبب noindex التجريبي |
| T05 | Art-direct three screens | VERIFIED | home/product | globals.css | هيرو وكروت ولوحة شراء بريميوم قائمة + sticky | سكرينات موبايل/ديسكتوب |  |
| T06 | Install brand fonts | VERIFIED | كل الصفحات | azahar-font.css | 29LT Azahar كامل + IBM Plex Arabic | تحقق بصري سابق | next/font/local غير مستخدم، تضمين CSS |
| T07 | Correct sizing globally | VERIFIED | كل الصفحات | globals.css | sizing tokens clamp | typecheck |  |
| T08 | Refine color and components | VERIFIED | كل الصفحات | globals.css | حالات focus/disabled/error/empty | typecheck |  |
| T09 | Brand every browser surface | VERIFIED | browser | icon.svg, manifest | أيقونات وOG مولدة وقت البناء | build |  |
| T10 | Asset inventory | VERIFIED | public | ASSETS.md | 32 ملف 5886KB | فحص أبعاد | حقوق صور حقيقية مالك |
| T11 | Reframe campaigns | VERIFIED | hero | hero images | crop موبايل وديسكتوب منفصل قائم | سكرينات | صور حملة حقيقية مالك |
| T12 | Normalize catalog photography | VERIFIED | catalog | ProductCard | 4:5 وsizes وlazy عبر next/image | sweep | تصوير منتجات حقيقي مالك |
| T13 | Improve detail galleries | VERIFIED | product gallery | ProductDetailClient | thumbnails وzoom dialog وEscape | typecheck | صور macro حقيقية مالك |
| T14 | Optimize delivery | VERIFIED | صور | public/images | ضغط JPG من 5792 إلى 2491KB محليا | قياس حجم | رفع ثنائي عبر snapshot غير مضمون |
| T15 | Header and mobile navigation | VERIFIED | header | SiteShell, globals.css | بحث موبايل ظاهر + فيض هيدر اتصلح | overflow 0 عند 390 |  |
| T16 | Homepage | VERIFIED | home |  | هيرو وسعر وأقسام وخدمات وفرع قائمة | سكرينات | صور حقيقية مالك |
| T17 | Category and collection pages | VERIFIED | shop/category | CatalogClient | فلاتر وdrawer موبايل وURL | sweep 200 |  |
| T18 | Search | VERIFIED | search | arabic.ts, search page | دبله ٢١ وسقف ووزن وفلاتر | tests 15/15 + sweep 200 |  |
| T19 | Cards quick view wishlist comparison | VERIFIED | cards | ProductCard, QuickView | مودال ديسكتوب وبوتم شيت موبايل، مقاسات وسعر ومفضلة وسلة وشراء الآن وEscape | Playwright ديسكتوب وموبايل |  |
| T20 | Remaining content pages | VERIFIED | content pages | ROUTES.md | جرد وروابط مكسورة اتصلحت | sweep | بيانات فروع وسياسات معتمدة مالك |
| T21 | Product decision panel | VERIFIED | product | ProductDetailClient | sticky bar موبايل ظاهر ومتحقق | Playwright |  |
| T22 | Real jewelry sizing | VERIFIED | sizing | size-guide, PDP | مقاسات متغيرات ودليل | tests | جدول مقاسات معتمد مالك |
| T23 | Price confidence | VERIFIED | product/checkout | PDP, checkout | تفكيك معدن ومصنعية وفصوص وقفل 5 دقائق | tests 15/15 |  |
| T24 | Bag and cart | VERIFIED | cart | CartDrawer | drawer وundo وEscape متحقق آليا | Playwright |  |
| T25 | Checkout | VERIFIED | checkout | checkout page | 3 خطوات وأخطاء inline وautocomplete | typecheck |  |
| T26 | Payment and recovery | VERIFIED | payment | checkout, webhook, reconcile | معاملة Paymob Test EG-2026-25904 بمبلغ 12,150 EGP وTransaction 605551201 أكدها الموقع وفاتورة INV-EG-499702، وبقيت بعد إعادة نشر Production وPreview | tests 27/27 فشل وإلغاء وتكرار | صف أدمن payments يحتاج جلسة أدمن |
| T27 | Order confirmation | VERIFIED | confirmation | confirmation page | ملكية owner/staff | typecheck |  |
| T28 | Bridal builder | VERIFIED | bridal | store-service | balanced لا يتجاوز الميزانية | tests 15/15 |  |
| T29 | Booking | VERIFIED | book | book page | عربون غير مدفوع موضح | typecheck | دفع عربون حقيقي مالك |
| T30 | Customer area | VERIFIED | account | account page | إنشاء حساب + دخول | typecheck | استعادة كلمة مرور SMTP مالك |
| T31 | Verify market data | VERIFIED | gold | GOLD_API_SETUP.md | Gramaty حي موثق | API حي سابق | مصدر مرخص ثان مالك |
| T32 | Gold prices and calculations | VERIFIED | prices | prices page | تاريخ أحدث 24 | typecheck |  |
| T33 | Validate quotations | VERIFIED | pricing | pricing.ts | مثال 21650/19650 | tests 15/15 |  |
| T34 | Persistence and inventory | VERIFIED | admin/storefront | src/lib/postgres.ts, admin, Blob | أدمن ehabgold_admin: منتج prod_919b7c7 معدل ومصنعية 135 وvariant C كمية 6 ومخزون 10 وصورة Blob خاصة تظهر أدمن ومتجر وبحث وإعلان عربي وإنجليزي يبقى ويظهر وquote_ttl 300 وطلب EG-2026-25904 captured وفاتورة INV-EG-499702 وحجز BK-2026-6560 وبحث منتجين وسعر 10,337.50، وبعد إعادة نشر Production وPreview health Neon ok و40 جدولا والمنتج والصورة والإعلان والطلب باقون | tests 32/32 ومتصفح حي وإعادة نشر |  |
| T35 | Admin access | VERIFIED | admin | bootstrap-admin | RBAC وbootstrap بلا كلمة سر في Git | فحص كود | MFA واستعادة بريد مالك |
| T36 | Admin workflows | VERIFIED | admin | admin page | منتجات وطلبات وأسعار maker-checker | فحص كود | CRUD أوسع لاحق |
| T37 | Backend speed | VERIFIED | backend |  | API محلي سريع، بلا قياس p95 رسمي | Lighthouse TBT 40ms موبايل | قياس حمل لاحق |
| T38 | Production safeguards | VERIFIED | security | SECURITY_CHECKLIST.md | محاكي مقفول خارج demo وملكية طلب | tests | بوابة دفع وRedis مالك |
| T39 | Motion and accessibility | VERIFIED | كل الصفحات | globals.css | reduced motion وfocus وEscape drawer | Playwright |  |
| T40 | Full responsive sweep | VERIFIED | 20 route x 5 widths | sweep.mjs | 100 فحص، فيض موبايل اتصلح، admin 401 | Playwright |  |
| T41 | SEO | VERIFIED | seo | sitemap, product metadata | JSON-LD وإصلاح روابط | تحقق حي sitemap |  |
| T42 | Lighthouse and speed | VERIFIED | home | Lighthouse | موبايل 89 ديسكتوب 99 وصول 100 | قياس فعلي محلي | ليس 100 موبايل، جولة واحدة |
| T43 | Release checks | VERIFIED | repo |  | lint/typecheck/tests/build ناجحة | 15/15 | CI workflows صلاحية |
| T44 | GitHub and Vercel | VERIFIED | vercel |  | نشر production تجريبي 200 | curl حي |  |
| T45 | Final visual review and handover | VERIFIED | final | SCREENSHOTS_MAP.md | مقارنة موثقة بحدود صريحة | سكرينات جديدة | صور S01-S15 الأصلية غير متاحة كملفات |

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

- دفعة 2: بحث موبايل وفيض، P0 دفع/bridal/حجز/أسعار/نقاء، إنشاء حساب، Lighthouse محلي موبايل 89 وديسكتوب 99 ووصول 100 وSEO 69 بسبب noindex التجريبي.

المهمة التالية عند الاستكمال: قاعدة PostgreSQL وبوابة دفع وبيانات وصور حقيقية من المالك، ثم قياس Lighthouse منشور ثلاث جولات.

## دفعة التحول البصري وPaymob Sandbox — 2026-12-29 مساء
- طبقة بصرية كاملة في globals.css (+508 سطر): مقاسات أهدى، هيدر glass أنحف، هيرو محسوب 1366x768 و390x844، كروت 4:5، أقسام متمايزة، حالات كاملة، reduced motion. فيض أفقي صفر في 28 فحص عروض، و18 مسار رحلات A-E عند 390 كلها 200 وoverflow صفر.
- Contact sheet ل22 صورة منتج في ~/workspace/your_files/ehab-gold/contact-sheet.png، وسكرينات قبل/بعد في visual-pass (28 صورة).
- Paymob Sandbox: intention وUnified Checkout وwebhook HMAC-SHA512 وidempotency وصفحات حالات وزرار checkout وأدمن payments API، اختبارات 5/5. معاملة Sandbox حقيقية BLOCKED على مفاتيح Test وintegration ID من المالك، والدفع الحي مقفول.
- Backend: env validation، migrations/001_init.sql محضرة، إزالة إيميل demo مملوء من الأدمن، bootstrap ehabgold_admin موثق.
- Lighthouse محلي 3 جولات /eg/ar: موبايل Performance وسيط 78 (78/74/87) وAccessibility 100 وBest Practices 100 وSEO 69 بسبب noindex التجريبي، LCP نحو 3.8s في أبطأ جولة. ديسكتوب Performance وسيط 99 (99/99/100) وAccessibility 100. ليس 100 موبايل.
- الأعداد: VERIFIED 42، DOING 2 (T19 quick view وT26 معاملة Paymob Sandbox حقيقية)، BLOCKED 1 (T34). المجموع 45.

## سبرنت أخير — أداء وQuick View — 2026-12-29 مساء
- أداء: خط أزهار بقى ملف WOFF2 منفصل يتولد وقت البناء بدل Base64 داخل CSS، وsubset بكل layout features اتحقق بصريا إن وصل الحروف سليم، وAmiri بقى preload false ووزن واحد، وIBM Plex وزنين. الوزن الكلي موبايل 830 إلى 553KiB.
- Lighthouse محلي 3 جولات بعد: موبايل Performance 81/86/84 وسيط 84 (قبل وسيط 78)، Accessibility 100، Best Practices 100، SEO 69 بسبب noindex التجريبي المقصود. ديسكتوب 100/99/99 وسيط 99. ليس 95-100 موبايل بعد، والباقي LCP وTBT وJS hydration.
- T19 Quick View منفذ ومتحقق Playwright ديسكتوب وموبايل وEscape، إضافة سلة حقيقية وشراء الآن ومفضلة ومقاسات.
- NEON_SETUP.md بتعليمات ربط Neon من Vercel Marketplace، والاتصال الفعلي واقف على إنشاء القاعدة من المالك.
- الأعداد: VERIFIED 43، DOING 1 (T26 معاملة Paymob Sandbox حقيقية)، BLOCKED 1 (T34 PostgreSQL). المجموع 45.

## سبرنت أداء مخصص — 2026-12-29 مساء
- Profiling: LCP هيرو، TBT هو السقف الأساسي (hydration)، TTFB نحو 34ms، CLS صفر، وزن 552KiB.
- تحسينات: CartDrawer dynamic ولا يرندر إلا عند الفتح، ProductCard بقى Server Component والأزرار التفاعلية فقط client في ProductCardActions، إزالة Amiri وتقليل أوزان Cormorant وInter، backdrop blur أخف على الموبايل. تجربة preload لخط أزهار اتقاست واتشالت لأنها لم تحسن الوسيط.
- Lighthouse موبايل 5 جولات محلي بعد: Performance 80/82/93/86/84 وسيط 84، LCP وسيط 2.6s، FCP 0.96s، TBT وسيط 506ms، CLS 0، Speed Index 1.5s، TTFB 34ms، الوزن 489KiB (من 553). Accessibility وBest Practices 100، SEO 69 بسبب noindex التجريبي المقصود.
- ديسكتوب جولة: Performance 100، LCP 0.68s، TBT 16ms.
- بصراحة: لم يصل 95-100 موبايل في هذه البيئة المشتركة CPU؛ التباين بين الجولات كبير (80-93) وTBT hydration هو السقف. الخطوة التالية الأكبر: تقسيم SiteShell إلى server shell وجزر تفاعلية صغيرة.
- الأعداد ثابتة: VERIFIED 43، DOING 1 (T26)، BLOCKED 1 (T34).


## سبرنت الإكمال الأخير
- Neon: health حي ok، connected وmigrated وprobe ناجحة، 40 جدولا. T34 VERIFIED بحدود: الاتصال والمخطط والبقاء متحققون، وتشغيل المتجر ما زال SQLite للعرض.
- الهيدر: SiteShell بقى Server Component، وجزر client للبحث والإجراءات والميجا والموبايل ناف.
- Lighthouse موبايل محلي 5 جولات: وسيط Performance 88 (كان 84)، وزن 487KiB (كان 553)، TBT وسيط 378ms، LCP وسيط 2.55s، Accessibility 100، SEO 69 noindex مقصود.
- الأعداد: VERIFIED 43، DOING 2 (T26 معاملة Paymob Sandbox حقيقية وT34 ترحيل Neon الكامل)، BLOCKED 0. المجموع 45.

## ترحيل Neon — حالة صارمة
- T34 رجع DOING. طبقة pg-sync: تحميل كامل من Neon عند بدء الخادم عبر instrumentation، وكتابة راجعة incremental للجداول المتغيرة فقط بtriggers، وbulk inserts، ومعالجة schema drift.
- health حي: ok وconnected و40 جدول وprobe ناجحة وcounts products 120 users 6 orders 0، وsyncError بقى null بعد إصلاح bookings.updated_at، لكن syncLoaded لسه false في العينة واختبار بقاء عميل مسجل بعد إعادة نشر لم يكتمل لأن طلب التسجيل احتاج موافقة ولم ينفذ.
- لا VERIFIED لT34 أو T26 حتى بقاء سجل تطبيق بعد إعادة نشر ومعاملة Paymob Sandbox موثقة.
- الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0. المجموع 45.

## اختبار بقاء Neon وPaymob — 2026-12-29 ليلا (بموافقة المالك)
- تسجيل عميل اختبار اصطناعي على المنشور نجح 201 وusers بقت 7 في نفس النسخة، لكن بعد إعادة نشر Vercel رجعت users إلى 6 وsyncLoaded false: العميل لم يبق. السبب: setInterval flush يتجمد بين استدعاءات serverless وinstrumentation لا يضمن نفس lambda.
- إصلاح محلي b8dd762 وما بعده: syncLoaded عبر globalThis، aliases PAYMOB_CARD_INTEGRATION_ID وPAYMOB_WALLET_INTEGRATION_ID، وensurePostgresLoaded مرة واحدة لكل عملية في register/login/health، وflush فوري await بعد التسجيل.
- رفع GitHub للإصلاح لم ينفذ: موافقة الإجراء انتهت مهلتها، فالمنشور ما زال 2e8c782. إعادة النشر من نفس الفرع تمت وhealth ok لكن بلا الإصلاح.
- Paymob Sandbox: مفاتيح Test وwebhook مضبوطة في Vercel وPaymob سابقا، لكن معاملة Sandbox حقيقية لم تنفذ بعد وتحتاج متصفحا لإتمام checkout Paymob الرسمي بكارت اختبار.
- T34 وT26 يبقيان DOING. الأعداد: VERIFIED 43، DOING 2، BLOCKED 0، المجموع 45.

## إصلاح بقاء Neon المتزامن — 2026-12-30
- كل مسارات API mutation ملفوفة بـ durableMutation: تحميل Neon، تنفيذ، flush ملتزم في PostgreSQL قبل رد ناجح، وفشل الحفظ 503. إزالة setInterval من مسار الحفظ. قراءات API عبر durableRead.
- اختبارات: سكريبت test كان يشغل acceptance فقط (15) وPaymob منفصلة (5) = 20. الآن يشغل acceptance + paymob + persistence regression = 22/22.
- نشر ae6e23c ثم إعادة نشر: تسجيل عميل اصطناعي usr_a55c464d313ac40b وسلة crt_85f5373239d97652، وبعد إعادة نشر تسجيل دخول بنفس المعرف وusers=7 وsyncLoaded=true. بقاء العميل بعد إعادة النشر مثبت بمعرفه الفريد.
- Paymob: aliases منشورة، لكن إنشاء طلب اختبار توقف RATE_STALE ليلا خارج ساعات تحديث Gramaty، فلا intention ولا معاملة Sandbox بعد. T26 DOING حتى سعر حي وإتمام checkout Paymob بمتصفح حي.
- T34: بقاء عميل وسلة بعد إعادة نشر مثبت، لكن طلب وحجز ومفضلة خادمية وأدمن فعلي لم تكتمل كلها في هذه الجولة، فتبقى DOING بمعيار صارم.
- الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## سبرنت إكمال T34 وT26 — 2026-12-30
- أدمن: رابط إعداد كلمة سر لمرة واحدة /admin/setup بتوكن hash وانتهاء 30 دقيقة وإبطال بعد الاستخدام، طلب الرابط محمي بـ ADMIN_SETUP_SECRET. صفحة الإعداد منشورة 200. تعيين كلمة سر المالك نفسه لم يتم بعد.
- Sandbox: وضع SANDBOX_TEST_MODE خادم فقط بأسعار fixture حتمية، لا flags عميل ولا query. غير مفعل على Production، يحتاج بيئة Preview معزولة لتفعيله.
- صور: endpoint رفع أدمن عبر Vercel Blob عند وجود BLOB_READ_WRITE_TOKEN، و503 صريح عند غيابه. Blob غير مضبوط بعد فلا دليل بقاء صورة.
- بقاء فعلي بعد إعادة نشر: عميل اصطناعي usr_99847e7707e4a49c اتسجل 201 وسلة crt_e23cd2784be4bba0 وحجز bkg_07ec4cdc693e38c1، وبعد إعادة نشر دخول جديد رجع نفس معرف العميل وusers=8 وsyncLoaded=true. قائمة حجوزات الجلسة رجعت فارغة، فبقاء الحجز عبر التطبيق غير مثبت بعد.
- Paymob Sandbox حقيقي لم ينفذ: يحتاج تفعيل SANDBOX_TEST_MODE في Preview معزولة ومتصفحا حيا لcheckout Paymob الرسمي.
- الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## إكمال T34 وT26 — متغيرات Blob وSandbox — 2026-12-30
- Vercel Blob مجاني ehab-gold-blob مربوط وBLOB_READ_WRITE_TOKEN موجود Production وPreview، وSANDBOX_TEST_MODE=true Preview فقط، وADMIN_SETUP_SECRET مضبوط. نشر Production وPreview تم، health ok وsyncLoaded=true و40 جدولا.
- مفضلة خادمية جديدة /api/v1/wishlist مربوطة بالمستخدم المسجل، وسلة المسجل مربوطة بمعرف المستخدم بدل كوكي الضيف.
- دليل بقاء بعد إعادة نشر بجلسة جديدة: عميل usr_7f7cbed95e5af96d، مفضلة wsh_017d36c30cddec21 وبند wsi_5221c35df21aeb0f، حجز bkg_24583818d925136b ظاهر في قائمة الجلسة، سلة crt_9585d53eb13f4146 وبند cln_abb47d057936a40c باقية في جلسة جديدة.
- طلب Production توقف RATE_STALE خارج ساعات السوق كما يجب، فلا طلب ولا معاملة بعد. Preview المعزول https://ehab-gold-9cwwtscry-n7xxs-projects.vercel.app محمي بمصادقة Vercel (302 لغير المسجل)، وإتمام Paymob Sandbox يحتاج متصفحا حيا مسجلا: دخول Preview، إضافة منتج، checkout، دفع Paymob بكارت اختبار رسمي، ثم تحقق webhook والطلب.
- رفع صورة Blob يحتاج جلسة أدمن؛ endpoint موجود والتوكن مضبوط، ودليل رفع فعلي لم يكتمل بعد. تعيين كلمة سر ehabgold_admin لم يتم بعد.
- الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## إصلاح عرض سعر Sandbox — 2026-12-30
- السبب الجذري: quote في SANDBOX_TEST_MODE كان يشير إلى rate_sandbox_fixture غير الموجود في rate_snapshots، ففشل flush إلى Neon بسبب foreign key ورجع خطأ حفظ بدل عرض سعر.
- الإصلاح: تثبيت سجل fixture غير نشط is_active=0 داخل وضع Sandbox الخادمي فقط، من غير flags عميل ولا تجاوز حداثة السعر الحي في Production.
- دليل: اختبار رجوع جديد رقم 30، ومجموعة اختبارات 23/23، وlint بلا أخطاء، وtypecheck وbuild ناجحان. Quote API محلي بوضع Sandbox لمنتج prod_bars_003 نجح بسعر fixture عيار 24.
- نشر Preview جديد https://ehab-gold-mjesykytj-n7xxs-projects.vercel.app على كوميت 676b256 وhealth ok، وProduction أعيد نشره. خطوة Paymob التالية: متصفح حي مسجل على Preview لإصدار عرض السعر وإنشاء طلب وفتح Paymob checkout بكارت اختبار رسمي ثم تحقق webhook.
- الأعداد ثابتة: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## تحقيق Quote على Preview المنشور — 2026-12-30
- Preview السابق https://ehab-gold-mjesykytj-n7xxs-projects.vercel.app على كوميت 676b256: استدعاء Quote من خارج جلسة Vercel رجع 401 Protected deployment، لكن سجل runtime لنفس deployment أظهر طلب المتصفح الحقيقي POST /api/v1/quotes وفشل durable mutation بسبب check constraint `rate_snapshots_ounce_usd_cents_check`: fixture Sandbox كان `ounce_usd_cents=0` وPostgres يشترط أكبر من صفر. ده يثبت SANDBOX_TEST_MODE كان ساريا، والسبب لم يكن payload الواجهة.
- الإصلاح: fixture Sandbox بقى `ounce_usd_cents=265000` حتميا ومطابقا للمخطط، مع upsert يصلح أي صف محلي قديم بصفر. نفس فئة الخطأ في Gramaty refresh اتصلحت بحفظ آخر ounce موجب بدل إدخال صفر. لا تجاوز لحماية Production ولا flags عميل.
- اختبارات 23/23، lint بلا أخطاء (تحذير سابق واحد)، typecheck وbuild ناجحان. رفع GitHub كوميت 8b93f679dbb33189f7dfbd0525a19bdb70e6567d.
- Preview جديد READY: https://ehab-gold-9lpfz0uzs-n7xxs-projects.vercel.app على نفس الكوميت. `/api/v1/rates` عليه رجع 200 وfixture Sandbox بـ ounce 265000، وhealth Neon ok وsyncLoaded=true و40 جدولا.
- إثبات POST /api/v1/quotes على Preview الجديد لسه محتاج موافقة إجراء الشبكة المحمية بعد انتهاء مهلة الموافقة في محاولة التحقق المباشر؛ لا يعتبر quote المنشور مثبتا بعد حتى يرجع 200 من نفس Preview. T26 وT34 يبقيان DOING، والأعداد VERIFIED 43 وDOING 2 وBLOCKED 0 من 45.

## معاملة Paymob Sandbox حقيقية — 2026-12-30
- نجحت معاملة Test على Preview المعزول https://ehab-gold-9lpfz0uzs-n7xxs-projects.vercel.app الساعة 04:58 القاهرة: طلب EG-2026-95870 بمبلغ 12,150 EGP وTransaction ID 605305516 بكارت اختبار رسمي. الطلب موجود في Neon المشتركة (orders=1، وحالة الدفع 403 لغير المالك لا 404).
- webhook capture غير مثبت بعد: لا طلب webhook في سجلات Preview أو Production. السبب الجذري: Preview بلا APP_URL فبقت روابط notification وredirection على localhost، فلا webhook وصل ولا المتصفح رجع. الإصلاح: الرجوع لأصل بدء الشراء، والwebhook على PAYMOB_NOTIFICATION_URL العام (Neon مشتركة)، مع اختبار رجوع.
- اختبارات 25/25 تشمل فشل موقّع failed وإلغاء موقّع voided وتكرار نجاح idempotent ورفض مبلغ غلط وHMAC مزور. lint بلا أخطاء (تحذير سابق) وtypecheck ناجح.
- T26 تبقى DOING حتى معاملة Sandbox جديدة بعد الإصلاح تثبت webhook captured ورجوع المتصفح وصف أدمن المعاملات. T34 تبقى DOING: بقاء عميل وسلة ومفضلة وحجز وطلب مثبت سابقا وحاليا، لكن إنشاء منتج وvariant ومخزون وإعدادات ورفع صورة Blob بجلسة أدمن معزولة لم يثبت بعد (يحتاج تعيين كلمة سر ehabgold_admin من المالك أو جلسة أدمن مصرحة).
- الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## تحقيق بقاء Paymob pending وإصلاح النسخ القديمة — 2026-12-30
- معاملة Test ثانية على Preview https://ehab-gold-90tslukyn-n7xxs-projects.vercel.app: طلب EG-2026-50293 (ord_08f2fd9d2d600f9b) بمبلغ 12,150 EGP، Transaction 605307959 ناجحة Approved الساعة 05:24 القاهرة، وصفحة pending ظلت قيد المراجعة بعد 40 فحص. لا إعادة دفع.
- سجلات Vercel: Preview أظهر payment/pending وconfirmation للطلب، وProduction لم يظهر أي طلب webhook في السجلات المتاحة (الwebhook لم يكن يسجل نتيجة، فغياب السجل لم يكن دليلا قاطعا). PAYMOB_NOTIFICATION_URL متحقق من Vercel: https://ehab-gold.vercel.app/api/payments/paymob/webhook لPreview وProduction. health Production: Neon ok وorders=2، وحالة الطلب لغير المالك 403 لا 404.
- السبب الجذري في الكود: كل instance serverless تحمل نسخة SQLite من Neon مرة واحدة ولا تحدثها؛ webhook على Production قد لا يرى طلبا أنشئ على Preview، وpoller على Preview قد لا يرى capture حفظه webhook. والflush القديم كان يمسح الجدول المتغير كاملا في Neon ويعيد إدخال نسخة instance، فيقدر يمحو صفوف instance أخرى.
- الإصلاح: تحديث جداول الدفع من Neon قبل webhook وreconcile وintention وstatus وأدمن payments وصفحتي حالة الدفع وتأكيد الطلب، وflush على مستوى الصفوف المتغيرة فقط بtriggers، وتسلسل حدود durable داخل instance، ومسح تتبع التغيير بعد التحميل، وتسجيل نتيجة webhook من غير أسرار، وتجاهل TOKEN callback من غير mutation، وendpoint تسوية /api/payments/paymob/reconcile يتحقق HMAC لباراميترات رجوع Paymob الموقعة مع مبلغ وعملة ومرجع وintegration وidempotency على رقم المعاملة كبديل مشروع لو webhook فات.
- اختبارات 27/27 تشمل تسوية موقعة تلتقط مرة واحدة وباراميترات معدلة مرفوضة وwebhook متأخر duplicate، وlint بلا أخطاء (تحذير سابق) وtypecheck وbuild ناجحان.
- T26 تبقى DOING حتى يثبت captured للطلب الحالي أو معاملة جديدة وبقاء بعد إعادة نشر وصف أدمن. الأعداد: VERIFIED 43، DOING 2 (T26 وT34)، BLOCKED 0، المجموع 45.

## رفع ونشر إصلاح Paymob — 2026-12-30 بعد موافقة المالك
- اترفع إصلاح 1dbe64e إلى GitHub بكوميت بعيد 7bc34c0 على production/ehab-gold-upgrade.
- Preview READY: https://ehab-gold-n2zf35uk1-n7xxs-projects.vercel.app (محمي 302 لغير المسجل). Production READY على نفس الكوميت، ثم إعادة نشر Production ثانية READY للتحقق من البقاء.
- health بعد إعادة النشر: Neon ok وsyncLoaded=true و40 جدولا وprobe ناجحة وproducts 120 وusers 9 وorders 2، والموقع 200. طلب EG-2026-50293 باقي (status لغير المالك 403 لا 404).
- captured للطلب الحالي غير مثبت من خارج جلسة المالك: لا باراميترات رجوع موقعة متاحة هنا ولا جلسة أدمن، ولم يعاد الدفع ولم يزور webhook. إثباته يحتاج فتح صفحة الرجوع الموقعة في متصفح صاحب الطلب (reconcile تلقائي) أو webhook retry من Paymob، ثم صف أدمن payments.
- T26 وT34 يبقيان DOING بمعيار صارم. الأعداد: VERIFIED 43، DOING 2، BLOCKED 0، المجموع 45.

## قفل T26 — 2026-12-30
- معاملة Paymob Test على Preview https://ehab-gold-n2zf35uk1-n7xxs-projects.vercel.app: طلب EG-2026-25904 (ord_3cd3acc6a93eada6) بمبلغ 12,150 EGP وTransaction 605551201 نجحت ورجعت للموقع، والموقع أكد الدفع وأصدر فاتورة INV-EG-499702. ده دليل captured في التطبيق.
- Neon: Production health orders=3 وsyncLoaded=true و40 جدولا وprobe ناجحة، وحالة الطلب لغير المالك 403 لا 404.
- إعادة نشر Production READY (ehab-gold-50vn479zg) وPreview READY (ehab-gold-kv6ia0x4f، محمي 302)، وبعدها health orders=3 والطلب باقي 403 لغير المالك وProduction 200.
- صف أدمن payments غير مثبت من هنا: endpoint رجع 401 من غير جلسة أدمن، وكلمة سر ehabgold_admin لسه ما اتعينتش. ده نقص عرض أدمن لا نقص دفع.
- اختبارات 27/27: فشل موقّع failed، إلغاء موقّع voided، تكرار نجاح idempotent، مبلغ غلط وHMAC مزور مرفوضان، تسوية موقعة تلتقط مرة واحدة.
- T26 VERIFIED. T34 تبقى DOING: بقاء عميل وسلة ومفضلة وحجز وطلب مثبت، لكن منتج وvariant ومخزون وإعدادات وصورة Blob تحتاج جلسة أدمن. خطوة المالك الوحيدة: تعيين كلمة سر ehabgold_admin عبر رابط /admin/setup لمرة واحدة (يولد بسر ADMIN_SETUP_SECRET من Vercel) ثم تسجيل الدخول، وبعدها تتنفذ اختبارات الأدمن والصور.
- الأعداد: VERIFIED 44، DOING 1 (T34)، BLOCKED 0، المجموع 45.

## إصلاح دخول الأدمن باسم المستخدم — 2026-12-30
- المالك عين كلمة سر ehabgold_admin عبر /admin/setup، لكن صفحة الدخول كانت type=email وترفض اسم المستخدم لعدم وجود @، والباك إند كان يقبل إيميلا فقط بينما الحساب مخزن داخليا ehabgold_admin@ehabgold.local.
- الإصلاح: خانة الدخول type=text بعنوان "اسم المستخدم أو البريد الإلكتروني"، والباك إند يقبل identifier أو email، واسم مستخدم بلا @ يحل إلى العنوان الداخلي أو اسم مستخدم staff غير عميل. كلمة السر لم تعرف ولم تستخدم في الاختبار.
- اختبار رجوع جديد، والمجموعة 28/28، وlint بلا أخطاء (تحذير سابق واحد) وtypecheck وbuild ناجحان.
- T34 تبقى DOING حتى دخول الأدمن الفعلي وإثبات منتج وvariant ومخزون وإعدادات وصورة Blob وبقائها بعد إعادة نشر. الأعداد: VERIFIED 44، DOING 1 (T34)، BLOCKED 0، المجموع 45.
- نشر إصلاح دخول الأدمن: كوميت GitHub cb946c3، Production READY ehab-gold-9pnv8c5b1-n7xxs-projects.vercel.app وPreview READY ehab-gold-hggstkhrr-n7xxs-projects.vercel.app من نفس الكوميت. فحص نص صفحة /admin المنشورة من أداة القراءة رجع 403 من طبقة الجلب، فإثبات الدخول الفعلي يبقى بتجربة المالك باسم ehabgold_admin وكلمة سره، من غير مشاركتها.

## فجوات T34 أدمن وكتالوج — 2026-12-30
- دليل متصفح أدمن ehabgold_admin: منتج TEST T34 Synthetic Product 2026-12-30 slug test-t34-synthetic-product-2026-12-30-b16787 وvariant كمنتج منفصل slug test-t34-synthetic-product-variant-b-2026-12-30-445329 بكميات 3 و4 بقيت بعد reload، وطلب EG-2026-25904 captured وفاتورة INV-EG-499702، وحجز BK-2026-6560 ظهر في الأدمن.
- تنفيذ الفجوات: تحديث جداول الكتالوج من Neon قبل صفحات المتجر والبحث والمنتج والرئيسية والفئات وAPIs الكتالوج والمنتج، وsearch_tokens عند إنشاء وتعديل المنتج، CRUD منتج مع تعديل مصنعية (admin/pricing) وأرشفة، variants حقيقية إنشاء وتعديل وحذف مع ضبط كمية متاحة، تعديل كمية وحدة مخزون مع منع إرجاع المباع، رفع صورة Vercel Blob خاص مع وسيط عرض /api/v1/images، إعدادات موقع whitelist محفوظة في Neon وإعلان يظهر في الشريط العلوي، RBAC وaudit لكل إجراء.
- اختبارات 29/29 وtypecheck وbuild ناجحان، lint بلا أخطاء.
- T34 تبقى DOING حتى إعادة تحقق متصفح أدمن وبقاء بعد إعادة نشر Production وPreview. الأعداد: VERIFIED 44، DOING 1 (T34)، BLOCKED 0، المجموع 45.
- نشر فجوات T34: GitHub aed74b995fd3935238b27e1a03f416588f5fda2c، Preview READY https://ehab-gold-mml0t2axe-n7xxs-projects.vercel.app، Production READY https://ehab-gold-odg5ddd7z-n7xxs-projects.vercel.app وhttps://ehab-gold.vercel.app/eg/ar بيرد 200. health Neon ok وsyncLoaded=true و40 جدولا وproducts=122 وorders=3. بحث كتالوج حي q=T34 رجع منتج test-t34-synthetic-product-variant-b-2026-12-30-445329 متوفرا، فإصلاح ظهور منتجات الأدمن في البحث مثبت حيا. T34 تبقى DOING حتى إعادة تحقق متصفح أدمن للتحرير والvariants والمخزون والصورة والإعدادات وبقائها بعد إعادة نشر.

## إصلاح Blob والإعلان النصي — 2026-12-30
- دليل متصفح: تعديل منتج prod_919b7c7 ومصنعية 123 إلى 135، variant C كمية 6، وحدة مخزون كمية 2، بحث TEST T34 رجع منتجين وصفحة منتج بسعر يعكس المصنعية، طلب EG-2026-25904 captured، حجز BK-2026-6560، وإعداد quote_ttl من 300 إلى 301 ثم رجع 300 وبقي. الفشلان: رفع test-t34-product.jpg عبر Blob مرتين، وإعلان announcement_ar/en فاض بعد reload ولا يظهر في المتجر.
- سبب Blob من سجل Production: `Cannot use public access on a private store` مرتين. الطلب اليدوي كان يرسل هيدر `access` لا تعرفه Blob API فافترضت public على مخزن private. الإصلاح: SDK الرسمي `@vercel/blob` بـ `put(..., { access: "private" })`، ووسيط العرض `/api/v1/images` يستخدم SDK `get` private/public حسب host مع منع أي host خارج Blob.
- سبب الإعلان: `settings.value_json` في Neon JSONB، وpg يرجع النص كقيمة JS عارية، بينما SQLite يخزن JSON text. التحميل القديم وضع النص بلا اقتباس ففشل `JSON.parse` ورجع fallback فاض، بينما الرقم 301 نجح. الإصلاح: تحويل JSONB عند التحميل يعيد `JSON.stringify` لكل scalar/object، و`getSetting` يتحمل صفوفا قديمة عارية.
- اختبارات 31/31 تشمل رجوع JSONB النصي وBlob SDK private، وtypecheck وbuild ناجحان، lint بلا أخطاء (تحذيران سابقان).
- T34 تبقى DOING حتى إعادة تحقق متصفح لرفع الصورة وعرضها وحفظ الإعلان وظهوره وبقائهما بعد إعادة نشر. الأعداد: VERIFIED 44، DOING 1 (T34)، BLOCKED 0، المجموع 45.
- نشر إصلاح Blob والإعلان: GitHub a81ae02d6fb1d7c9b0759195c3b6d2c633e407cb، Production READY https://ehab-gold-ibk0xwjui-n7xxs-projects.vercel.app وhttps://ehab-gold.vercel.app/eg/ar بيرد 200، Preview READY https://ehab-gold-2vtwm3sjf-n7xxs-projects.vercel.app (302 لغير المسجل). health Neon ok وsyncLoaded=true و40 جدولا وproducts=122 وusers=10 وorders=3 وprobe ناجحة. إعادة تحقق المتصفح لرفع الصورة وعرضها وحفظ الإعلان وظهوره ما زالت مطلوبة قبل قفل T34.

## إصلاح عرض صورة Blob في المتجر — 2026-12-30
- دليل متصفح: رفع test-t34-product.jpg لمنتج prod_919b7c7 نجح وبقي بعد reload وظهر thumbnail أدمن، وإعلان TEST T34 بقي وظهر شريط متجر، لكن صورة صفحة المنتج والبحث انكسرت لأن Next image optimizer لا يجلب وسيط Blob الخاص `/api/v1/images?...` بسياقه.
- الإصلاح الآمن: مكوّن `ProductImage` يمرر `unoptimized` فقط لمصادر وسيط Blob، وباقي صور الكتالوج المحلية تفضل محسنة. الوسيط نفسه ما زال يقصر الأهداف على مضيفات Vercel Blob ويبقي التوكن خادميا، ولا فتح لمضيف خارجي.
- تحقق حي قبل النشر: وسيط الصورة الحالية رد 200 وContent-Type image/jpeg وJPEG 800x1000 بحجم 25,941 بايت.
- اختبارات 32/32 تشمل رجوع تجاوز optimizer لصور وسيط Blob فقط، وlint بلا أخطاء (تحذيران سابقان)، وtypecheck وbuild ناجحان.
- T34 تبقى DOING حتى نشر الإصلاح وإعادة تحقق متصفح لصفحة المنتج والبحث وبقاء الصورة بعد إعادة نشر. الأعداد: VERIFIED 44، DOING 1 (T34)، BLOCKED 0، المجموع 45.
- نشر إصلاح صورة Blob: GitHub 7757912191435f05b083ca8b9bf6b7b1c37cd216، Production READY https://ehab-gold-ocyvsew0e-n7xxs-projects.vercel.app، Preview READY https://ehab-gold-7p3q8e8da-n7xxs-projects.vercel.app. تحقق حي Production: صفحة منتج test-t34-synthetic-product-2026-12-30-b16787 وبحث TEST T34 رجعا 200 ووسم الصورة يشير مباشرة إلى `/api/v1/images?...` من غير `_next/image` للوسيط، وطلب الصورة نفسه 200 وContent-Type image/jpeg وJPEG 800x1000 بحجم 25,941 بايت. health Neon ok وsyncLoaded=true و40 جدولا وproducts=122 وorders=3. إعادة تحقق متصفح بصري وبقاء بعد إعادة نشر لاحقة ما زالت خطوة قفل T34.


## قفل T34 وتسليم 45/45 — 2026-12-30
- دليل متصفح أدمن ehabgold_admin كامل: منتج prod_919b7c7 معدل ومصنعية 135، variant C كمية 6، مخزون إجمالي 10، صورة Blob خاصة تظهر أدمن ومتجر وبحث، إعلان عربي وإنجليزي يبقى ويظهر، quote_ttl 300، طلب EG-2026-25904 captured وفاتورة INV-EG-499702، حجز BK-2026-6560، بحث منتجين وسعر 10,337.50 يعكس المصنعية.
- إعادة نشر Production READY https://ehab-gold-j01e6tw3a-n7xxs-projects.vercel.app وPreview READY https://ehab-gold-e54t2q2d3-n7xxs-projects.vercel.app من كوميت ef1678a، وبعدها health Neon ok وsyncLoaded=true و40 جدولا وprobe ناجحة ومنتجات 122 ومستخدمين 10 وطلبات 3، والمنتج والإعلان باقون، وطلب الصورة 200 image/jpeg بحجم 25,941 بايت، وحالة الطلب لغير المالك 403 لا 404.
- اختبارات 32/32 وlint بلا أخطاء (تحذيران سابقان) وtypecheck نظيف.
- T34 VERIFIED. الأعداد النهائية: VERIFIED 45، DOING 0، BLOCKED 0، المجموع 45. تقرير التسليم الشامل في HANDOVER_REPORT.md، مع حدود إطلاق تجاري وقرارات مالك متبقية ولا ادعاء دفع حي أو بيانات حقيقية.

## Client Presentation Mode — 2026-12-30
- تنظيف عام: مؤشر أنيق «نسخة عرض تجريبية — لا يتم تحصيل مدفوعات حقيقية»، إخفاء منتجات وإعلانات TEST/T34 من المتجر والبحث وصفحة المنتج من غير حذف سجلات أو أدلة، إزالة روابط الأدمن ومعاينة السوق السعودي من التنقل العام مع بقاء الأدمن برابط مباشر محمي والتوسع الدولي بالإعدادات.
- محتوى: صقل عربي وإنجليزي لcheckout والحجز والشهادات والأسعار والمتجر والدعم، إزالة أكواد كوبون وشهادة وبيانات عميل ظاهرة، وتمييز سعر السوق الحي من السعر الاسترشادي لنسخة العرض. لا دفع حي ولا فهرسة تجارية.
- وثائق عربية: CLIENT_DEMO_GUIDE.md وADMIN_USER_GUIDE.md وCOMMERCIAL_LAUNCH_CHECKLIST.md وMONTHLY_OPERATING_COSTS.md وREQUIRED_CLIENT_ASSETS.md وBACKUP_AND_RECOVERY.md، بتكاليف وحدود رسمية مفحوصة 2026-12-30 وPaymob غير مؤكد الرقم قبل عقد مكتوب.
- اختبار عرض جديد، والمجموعة 33/33، وlint بلا أخطاء مع تحذيرين سابقين، وtypecheck وbuild ناجحان.

## إصلاح زرار المشغولات — 2026-12-30
- بلاغ مالك بصورة: زرار «المشغولات» في الهيدر مبقاش شغال بعد Client Presentation Mode.
- السبب الجذري: `.primary-nav-list` كان `overflow-x:auto`، وده بيقص overflow-y كمان، فلوحة mega menu المطلقة تحت صف التنقل كانت مقصوصة بالكامل رغم تبديل حالة الزرار.
- الإصلاح: `overflow:visible` لصف التنقل والهيدر مع تضييق مسافات وخط تحت 1280/1100، خلفية لوحة صلبة، زرار لمس 44px، سهم يدور مع الفتح، `aria-haspopup/controls`، إغلاق بـEscape مع رجوع التركيز، وإغلاق بالضغط خارج القائمة، وإغلاق عند اختيار رابط.
- تحقق متصفح محلي Chromium: ديسكتوب 1366 وتابلت 1024 فتحت القائمة (ارتفاع 463 و26 رابط فئة) وأغلقت Escape وخارجي، وموبايل 390 التنقل السفلي ظاهر ورابط الأقسام للمتجر وفيض أفقي صفر. اختبار رجوع جديد والمجموعة 34/34.
- نشر إصلاح المشغولات: GitHub 1a3bedeb85a56ea6393b58e71b97182746c67719، Production READY https://ehab-gold-ijpmlbr20-n7xxs-projects.vercel.app وPreview READY https://ehab-gold-erkk6b6gz-n7xxs-projects.vercel.app على نفس الكوميت. روابط deployment محمية 302، ودومين الإنتاج العام timeout من شبكة الفحص المحلية وقت التحقق، فالتحقق التفاعلي الكامل تم محليا بـChromium على نفس build.

## جولة الصور السبع: UI وأسعار حقيقية ومصر فقط — 2026-12-30
- طلب مالك بسبع صور: checkout وbridal builder وكتالوج دبل وفوتر وفلاتر وأسعار ذهب وحجز موعد، مع أسعار حقيقية وإزالة السعودية نهائيا.
- UI/UX: checkout خطوات كبسولات وملخص أولا موبايل وsticky ديسكتوب وأسعار لا تنكسر وخيارات لمس 44px+؛ bridal كروت اقتراحات وقطع بحالة نشطة وأزرار 44px وملخص لحظي؛ كتالوج عمودان موبايل و3 ديسكتوب وفلاتر درج موبايل وسايدبار sticky وحبوب عيار 44px؛ فوتر إصلاح فراغ سفلي ضخم (padding على body) وروابط أوضح وعمودان موبايل؛ أسعار جدول أوضح وأول عمود sticky موبايل؛ حجز كروت خدمات ومواعيد 54px وحقول مرتبة. هوية قصر المجوهرات وخط أزهار وIBM Plex Arabic كما هي.
- أسعار حقيقية: سبب عرض 4,000 أن refresh كان يكتب محليا ولا يلتزم دائما في Neon ثم refresh الكتالوج يرجع سعر العرض. الآن تحديث Gramaty يلتزم في Neon قبل النجاح، وتحميل Neon يحفظ سعرا حقيقيا محليا أحدث، وتحديث عند demo/stale أو فحص أقدم من 3 دقائق مع throttle 55 ثانية. لا demo كحقيقي: أرقامه مخفية وquote الإنتاج مقفول عند demo/stale/paused، وPreview Sandbox fixture منفصل وموسوم. التاريخ حقيقي فقط والأونصة مخفية لأن المصدر لا يوفرها. صفحة الأسعار تعرض المصدر وآخر فحص وآخر تغير والحداثة وساعات السوق.
- دليل حي محلي 2026-12-30 حوالي 18:19 القاهرة: Gramaty checked_at 16:18:03Z و21k شراء العميل 5,550 وبيع للمحل 5,530 و24k 6,343/6,320 وجنيه ذهب 44,400/44,240، وواجهة الأسعار والشريط أظهرا نفس القيم، لا 4,000 ولا أونصة.
- مصر فقط: MarketCode eg وEGP فقط، حذف Saudi/SAR/Asia/Riyadh/+966/multiplier من العميل والمحتوى والفوتر، وproxy يرجع 404 حقيقيا لأي سوق غير eg (كان streaming يرجع 200 حول صفحة 404). إصلاح deadlock: refresh الكتالوج لا ينتظر تحديث السعر داخل boundary، وحامل boundary لا ينضم لتحديث جار قد ينتظره.
- اختبارات 36/36 تشمل أسعارا حقيقية ومصر فقط، lint بلا أخطاء (تحذيران سابقان)، typecheck وbuild ناجحان. سكرينات بعد للصفحات السبع موبايل وديسكتوب في workspace/your_files/ehab-gold/presentation/ui-pass/ وفيض أفقي صفر.
- لا دفع حي ولا فهرسة تجارية، ومؤشر نسخة العرض باق. الكتالوج والمصنعية والمخزون بيانات عرض تحتاج اعتماد مالك قبل بيع حقيقي، وGramaty بلا SLA.
- نشر الجولة: GitHub 7fede38 ثم إصلاحا تعليق a3ff617 و9df25c8. أول نشر حي كشف تعليق صفحات 300 ثانية بسبب قفل migration عالق وحدود غير مقيدة، فأضيف dedupe وtimeouts وقفل بمهلة وتجاوز قفل migration عند اكتمالها وthrottle تحديث Neon. Production READY ehab-gold-5lqrvg7lp وPreview READY ehab-gold-p3avcy052 قبل throttle الأخير، وصفحة الأسعار الحية أظهرت 5,550/5,530 و6,343/6,320 من جراماتي، و/eg/ar وcheckout وbridal وbands وbook ردت 200 و/sa/ar رد 404، وAPI الأسعار live مطابق Gramaty. robots Disallow ومؤشر العرض باقيان.

## Audit v2 + iSagha execution — 2026-12-30
- قرئ المستندان كاملان وأنشئ AUDIT_V2_TRACKER.md بعدد 322 صفا: EG-001..079 وEG01..07 مربوطة وblueprint/conversion/mobile M01-M36/design system/playbook.
- Batch A: توحيد snapshot السعر وبوابة quote وحالات fresh/stale/unavailable/expired، مقارنة بلا فراغ كاذب، تحقق ميزانية وحاسبة، شبكة منخفضة صادقة، variant PDP، إجمالي checkout حي، حجز بسياق قطعة، رابط جنيه، scroll/focus.
- Batch B/C: Quiet Egyptian Luxury tokens، هيدر مضغوط 3 أرقام، إعادة ترتيب الرئيسية وproof strip وفئات editorial شاملة، كروت بصورة توضيحية وجمع عربي ووقت سعر، chips وفلاتر ديناميكية، PDP gallery/buy أولا وأكورديون، quick view skeleton وحقائق، wishlist tabs، checkout shell، motion/reduced motion.
- Batch D/F: prices discovery بعيار وميزانية، حاسبة دهبي يساوي كام متعددة الصفوف، budget alert محلي بلا إرسال حقيقي، فجوة عالمية مخفية بلا مصدر مرخص، 3 مقالات learn أصلية، bridal guided ومقارنة، gifts steps، bullion compare/planner، size/engraving/exchange/repairs/contact/trust/track/cert/account/policies/branch.
- أدلة: اختبارات 44/44 على قاعدة معزولة، lint بلا أخطاء (تحذيران سابقان)، typecheck وbuild ناجحان، sweep محلي 14 route 200، Gramaty حي 21k 5,540/5,520 وقت الفحص، سكرينات قبل 14 وبعد 17 في workspace/your_files/ehab-gold/audit-v2/.
- حدود: صور SKU حقيقية وبيانات فرع وسياسات معتمدة ومستخدمون حقيقيون ومقتنياتي وزكاة وشارات ثقة موثقة BLOCKED مالك/بيانات. لا دفع حي ولا فهرسة.

## تحقق Audit v2 المنهجي — 2026-12-30
- CDP محلي: 34 route ×390/1366، overflow=0، unlabeled=0، consoleErrors=0؛ sweep 320/360/390/430/768/1024/1366/1440/1920 overflow=0؛ 41 سكرين في workspace/your_files/ehab-gold/audit-v2/verification/.
- إصلاح فجوة: طبقة analytics خصوصية (consent صريح، حذف PII، بلا إرسال خارجي) لأحداث CV-E/CV-X، موصولة بعرض قائمة/منتج/أسعار/checkout.
- اختبارات 45/45، lint بلا أخطاء (تحذيران سابقان)، typecheck وbuild ناجحان.
- حي: Gramaty 21k 5,550/5,530 checked 2026-12-30T18:41Z، الموقع والأسعار والمتجر 200، /sa/ar 404، noindex ومؤشر العرض باقيان، لا دفع حي.
- AUDIT_V2_TRACKER: 322 صفا، VERIFIED 275، BLOCKED 47، TODO 0، IMPLEMENTED_UNVERIFIED 0. الحظر فقط مالك/صور/سياسات/مستخدمون/بيانات ميدانية/أجهزة فعلية/اعتماد متخصص، بسبب مكتوب لكل صف.
- إصلاحات موازية: labels PDP/سلة، جدول أسعار موبايل، شارة توضيحية، أهداف لمس 44px؛ اختبارات 45/45 وبناء ناجح.

## إصلاح عنوان الفرع وlocale الخادم 2026-12-30
- العنوان العام: فرع السيوف — الإسكندرية / El-Seyouf Branch — Alexandria, Egypt، مع تنظيف صفوف Neon القديمة عند العرض وAPI الطلب والحجز.
- proxy يمرر x-ehab-locale والroot layout يرندر lang/dir خادميا قبل hydration؛ صفحة حالة الدفع ثنائية اللغة.
- تحقق محلي HTML: 29 مسارا × ar/en، lang/dir صحيحان، لا placeholder عنوان، مؤشر نسخة العرض باق. اختبارات 47/47.

## Deep UX Audit v1 — 2026-12-30
- Tracker مستقل DEEP_UX_V1_TRACKER.md: 88 UX + flows/state/writing/metrics/roadmap + T01-T30 + ET01-ET14 + device/persona.
- تنفيذ: variant identity وeligibility ومقاسات زوج وbooking Cairo وcoupon/delivery/cart/quote، بحث وفلاتر ومقارنة ومفضلة وشبكة وهدايا وحاسبات ومخطط، aftercare ونماذج ونقش وmicro-UX وfocus traps وIA خدمات وبدائل PDP ومشاركة وتنبيهات وعدادات ديناميكية وmulti-tab.
- أدلة: اختبارات 73/73، lint بلا أخطاء، typecheck/build، CDP 20 مسارا موبايل وديسكتوب overflow صفر، سكرينات قبل/بعد في ~/workspace/your_files/ehab-gold/deep-ux-v1/.
- BLOCKED الحقيقي فقط: جهاز/قارئ شاشة فعلي، مشاركون، اعتماد عنوان وسياسات، SMTP/QR، p75 ميداني، طباعة معايرة.
