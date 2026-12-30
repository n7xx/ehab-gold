# Ehab Gold — Routes Inventory (read-only)

- Repo: `~/workspace/reviews/ehab-gold` — no repo file modified. Static reading only, no live HTTP test, no build/run.
- Date of inventory: 2026-12-29.
- **Counts: 36 `page.tsx` (34 under `[market]/[locale]`, 1 root, 1 admin) + 28 `route.ts` API routes** (27 under `/api/v1`, 1 cron) + 2 layouts + `sitemap.ts` + `robots.ts` + `manifest.ts`. **No middleware** (`middleware.ts` absent at root and in `src/`). No custom `not-found.tsx`/`error.tsx`/`loading.tsx` seen in `src/app`.
- Routing model: `/[market]/[locale]/...`, markets `eg|sa` (sa = preview, shipping disabled per SiteShell), locales `ar|en`; layout `src/app/[market]/[locale]/layout.tsx` calls `notFound()` for any other market/locale and wraps pages in `StoreProvider` + `SiteShell`. Root layout reads the proxy `x-ehab-locale` request header and server-renders `lang="ar" dir="rtl"` or `lang="en" dir="ltr"` before hydration.
- Test URLs below use `eg/ar` as requested; swap `ar`→`en` for English, `eg`→`sa` for the preview market.
- Status legend: OK = route exists with an inbound entry point; REDIRECT; WEAK = only footer/mega-menu/sitemap entry; ORPHAN-ish = reachable only via generated/direct link; RISK = broken/soft-404/i18n/privacy concern found by reading code.

## 1) Pages (36)

| route | template | role | language | test URL (eg/ar) | entry point | main action | status |
|---|---|---|---|---|---|---|---|
| `/` | `src/app/page.tsx` | guest | — | `/` | direct / domain root | `redirect("/eg/ar")` | REDIRECT |
| `/[market]/[locale]` | `.../[locale]/page.tsx` | guest | ar/en | `/eg/ar` | root redirect, logo, mobile nav | Hero, rates, categories, featured, bridal, budget, bullion, services, branch, trust, FAQ | OK |
| `/[market]/[locale]/shop` | `.../shop/page.tsx` | guest | ar/en | `/eg/ar/shop` | mega-menu, footer, mobile nav, empty search, HomeBudgetForm, home rate cards | Catalog + filters (CatalogClient) | OK |
| `/[market]/[locale]/search` | `.../search/page.tsx` | guest | ar/en | `/eg/ar/search?q=خاتم` | SiteShell header search form | Smart search results | OK (form-only entry) |
| `/[market]/[locale]/jewelry/[category]` | `.../jewelry/[category]/page.tsx` | guest | ar/en | `/eg/ar/jewelry/rings` (also bands, necklaces, bangles, bracelets, earrings, pendants, sets, anklets) | mega-menu (9 cats), home category grid, PDP breadcrumb | Category catalog | RISK: unknown category renders empty catalog with slug as heading (soft-404, no `notFound()`) |
| `/[market]/[locale]/bullion/[category]` | `.../bullion/[category]/page.tsx` | guest | ar/en | `/eg/ar/bullion/bars`, `/eg/ar/bullion/coins` | nav, mega-menu, footer, PDP breadcrumb | Bars/coins catalog | RISK: same soft-404 for unknown category; static `compare`/`planner` win over `[category]` |
| `/[market]/[locale]/bullion/compare` | `.../bullion/compare/page.tsx` | guest | ar/en | `/eg/ar/bullion/compare` | mega-menu, home bullion section | Per-gram cost comparison | OK |
| `/[market]/[locale]/bullion/planner` | `.../bullion/planner/page.tsx` | guest | ar/en | `/eg/ar/bullion/planner` | mega-menu, home | Savings-budget plans (BullionPlannerClient → product links) | OK |
| `/[market]/[locale]/products/[slug]` | `.../products/[slug]/page.tsx` | guest | ar/en | `/eg/ar/products/solitaire-classic-sample` (linked from home) | ProductCard everywhere, home bullion table, planner, PDP set components | PDP: variants, price breakdown, add-to-cart, buy-now, book try-on, restock alert, WhatsApp | OK; slug validity depends on DB seed |
| `/[market]/[locale]/bridal` | `.../bridal/page.tsx` | guest | ar/en | `/eg/ar/bridal` | **sitemap only** (no nav/UI link found) | `redirect(.../bridal/builder)` | REDIRECT + WEAK/orphan-ish entry |
| `/[market]/[locale]/bridal/builder` | `.../bridal/builder/page.tsx` | guest (owner cookie) | ar/en | `/eg/ar/bridal/builder` | nav, mega-menu, footer, mobile nav, home hero/section, ShareView fallback | Build shabka by budget, pin/swap, share link, add-all-to-cart, book try-on | OK (signature flow) |
| `/[market]/[locale]/gifts/finder` | `.../gifts/finder/page.tsx` | guest | ar/en | `/eg/ar/gifts/finder?maxPrice=25000` | nav, mega-menu, home services | No-size gift picks by budget cap | OK |
| `/[market]/[locale]/prices` | `.../prices/page.tsx` | guest | ar/en | `/eg/ar/prices` | ticker, nav, footer, home | Gold price center + price alert form | OK |
| `/[market]/[locale]/pricing-methodology` | `.../pricing-methodology/page.tsx` | guest | ar/en | `/eg/ar/pricing-methodology` | demo ribbon, footer, home | How pricing is calculated | OK |
| `/[market]/[locale]/calculators/gold` | `.../calculators/gold/page.tsx` | guest | ar/en | `/eg/ar/calculators/gold` | footer only (+ sitemap); calculator also embedded in `/exchange` | Weight/budget/resale calculator | WEAK entry |
| `/[market]/[locale]/book` | `.../book/page.tsx` | guest (owner cookie) | ar/en | `/eg/ar/book?service=bridal_tryon` | nav, footer, home, PDP (`piece_tryon`), bridal builder, branch page | Pick service/date/slot, create booking (slots API + bookings API) | OK |
| `/[market]/[locale]/branches/[slug]` | `.../branches/[slug]/page.tsx` | guest | ar/en | `/eg/ar/branches/seyouf` | home branch section only | Branch details, hours, directions, book CTA | RISK: `slug` param is ignored, always renders first branch, any slug returns 200 (duplicate/soft route); no `/branches` index page exists |
| `/[market]/[locale]/cart` | `.../cart/page.tsx` | guest (owner cookie) | ar/en | `/eg/ar/cart` | header bag icon, bridal add-all | Review lines, coupon, qty, go to checkout/book | OK; robots-disallowed |
| `/[market]/[locale]/checkout` | `.../checkout/page.tsx` | guest (owner cookie) | ar/en | `/eg/ar/checkout` (buy-now: `?buyNow=<id>&variantId=<id>&qty=1`) | cart, PDP Buy Now | Quote lock, contact/fulfillment, create order, payment simulator | OK; robots-disallowed; demo payment only |
| `/[market]/[locale]/orders/[id]/confirmation` | `.../orders/[id]/confirmation/page.tsx` | anyone with id/order number | ar/en | `/eg/ar/orders/<orderId-or-number>/confirmation` | checkout completion flow | Order/invoice status, lines | ORPHAN-ish (flow-only) + RISK: no ownership check in page code, unlike `GET /api/v1/orders/[id]` which requires owner/phone/staff |
| `/[market]/[locale]/track` | `.../track/page.tsx` | guest + phone verify | **ar only (hard-coded)** | `/eg/ar/track` (en URL still shows Arabic) | footer only; confirmation not-found fallback | Track order by number + registered phone | WEAK + i18n gap |
| `/[market]/[locale]/account` | `.../account/page.tsx` | guest→customer | ar/en | `/eg/ar/account` | header user icon, mobile nav | Login, my orders/bookings/bridal sets, logout (no register form seen on page) | OK; robots-disallowed |
| `/[market]/[locale]/wishlist` | `.../wishlist/page.tsx` | guest (localStorage) | ar/en | `/eg/ar/wishlist` | header heart, mobile nav | Saved pieces | OK |
| `/[market]/[locale]/compare` | `.../compare/page.tsx` | guest (localStorage, max 4) | ar/en | `/eg/ar/compare` | header scale icon (desktop), footer | Compare up to 4 pieces | OK |
| `/[market]/[locale]/share/[token]` | `.../share/[token]/page.tsx` | invited guest with token | ar/en | `/eg/ar/share/<token-from-bridal-builder>` | generated share link (7-day, revocable) | View shared shabka, vote favorite | ORPHAN-ish by design (private link); revoked/expired states handled |
| `/[market]/[locale]/learn` | `.../learn/page.tsx` | guest | ar/en | `/eg/ar/learn` | nav | Article index from DB | OK |
| `/[market]/[locale]/learn/[slug]` | `.../learn/[slug]/page.tsx` | guest | ar/en | `/eg/ar/learn/karat-18-vs-21-vs-24`, `/eg/ar/learn/bars-vs-coins` (home-linked) | learn index, home trust links | Article body; `notFound()` for unknown slug | OK; articles absent from sitemap |
| `/[market]/[locale]/size-guide` | `.../size-guide/page.tsx` | guest | **ar only (hard-coded)** | `/eg/ar/size-guide` | nav, PDP variant selector, home | Ring/bangle sizing, print calibration | i18n gap |
| `/[market]/[locale]/custom` | `.../custom/page.tsx` | guest | **ar only** (page + ServiceRequestForm) | `/eg/ar/custom` | mega-menu only (+ sitemap) | Custom-design service request | WEAK + i18n gap |
| `/[market]/[locale]/engraving` | `.../engraving/page.tsx` | guest | **ar only** | `/eg/ar/engraving` | mega-menu, home services (+ sitemap) | Engraving text preview (no submit/order action) | i18n gap; dead-end (no CTA onward) |
| `/[market]/[locale]/exchange` | `.../exchange/page.tsx` | guest | mixed: calculator ar/en, headings/form **ar only** | `/eg/ar/exchange` | mega-menu, home services (+ sitemap) | Old-gold estimate + appraisal request | i18n gap |
| `/[market]/[locale]/repairs` | `.../repairs/page.tsx` | guest | **ar only** | `/eg/ar/repairs` | mega-menu, home services (+ sitemap) | Repair/resizing request | i18n gap |
| `/[market]/[locale]/certificates/verify` | `.../certificates/verify/page.tsx` | guest | ar/en (assumed; entry via `?code=`) | `/eg/ar/certificates/verify?code=<certificateCode>` | mega-menu, footer, home, PDP certificate link | Verify piece certificate via services API | OK |
| `/[market]/[locale]/contact` | `.../contact/page.tsx` | guest | **ar only** | `/eg/ar/contact` | footer only (+ sitemap) | Contact form + WhatsApp number | WEAK + i18n gap |
| `/[market]/[locale]/policies/[slug]` | `.../policies/[slug]/page.tsx` | guest | ar/en | `/eg/ar/policies/pricing`, `deposits-bookings`, `returns`, `shipping`, `privacy` | footer (5 slugs) | Versioned policy from DB; `notFound()` unknown | OK; any extra DB policy slug is orphan (no index); absent from sitemap |
| `/admin` | `src/app/admin/page.tsx` | staff RBAC (admin/sales/pricing/inventory/finance/content/support per overview API) | **ar only**, outside market/locale | `/admin` | **public demo ribbon + footer link on every storefront page** | Login, KPIs, maker-checker rates, bookings/POS, orders, products, inventory, audit, demo reset | RISK: admin entry exposed to all visitors (auth still enforced by APIs); robots-disallowed |

## 2) API routes (28)

Language for APIs: JSON; several error payloads carry `messageAr`/`messageEn`, some Arabic-only. Test URL = path (add method). Entry point = UI caller found in components/pages, or external.

| route | template | role | language | test URL (eg/ar n/a) | entry point | main action | status |
|---|---|---|---|---|---|---|---|
| `GET /api/cron/gold-prices` | `api/cron/gold-prices/route.ts` | cron secret bearer | JSON | `/api/cron/gold-prices` | Vercel Cron (external) | Refresh gold prices; 503 if `CRON_SECRET` unset, 401 wrong secret | OK, external-only |
| `GET /api/v1/rates` | `api/v1/rates/route.ts` | public | JSON | `/api/v1/rates?history=1` | prices/ticker data path | Active rate (+history), self-healing refresh if stale/demo | OK |
| `GET /api/v1/catalog` | `api/v1/catalog/route.ts` | public | JSON | `/api/v1/catalog?market=eg&category=rings` | **no UI caller found** (pages query server-side directly) | Filtered catalog query | ORPHAN-ish public API |
| `GET /api/v1/products/[slug]` | `api/v1/products/[slug]/route.ts` | public | JSON ar/en errors | `/api/v1/products/solitaire-classic-sample?market=eg` | checkout buy-now (passes product id; handler resolves via detail lookup) | Product detail; 404 unknown | OK |
| `POST /api/v1/alerts` | `api/v1/alerts/route.ts` | guest | JSON | `/api/v1/alerts` | PriceAlertForm (prices), PDP restock | Create price/stock alert | OK |
| `POST /api/v1/auth/register` | `api/v1/auth/register/route.ts` | guest | JSON, ar errors | `/api/v1/auth/register` | **no register form found in account page read** | Create customer + session cookie; rate-limited, same-origin | ORPHAN-ish (API without UI entry found) |
| `POST /api/v1/auth/login` | `api/v1/auth/login/route.ts` | customer/staff | JSON ar/en | `/api/v1/auth/login` | account page, admin page | Login + session cookie; rate-limited | OK |
| `GET,POST /api/v1/auth/me` | `api/v1/auth/me/route.ts` | session user | JSON | `/api/v1/auth/me` | account page, admin logout | GET current user; POST = logout | OK |
| `GET,POST /api/v1/cart` + `PATCH,DELETE` | `api/v1/cart/route.ts` | guest owner cookie | JSON ar/en | `/api/v1/cart` | StoreProvider, PDP, bridal builder, cart, checkout | Hydrate/add/qty+coupon/remove lines, quote preview | OK |
| `POST /api/v1/quotes` | `api/v1/quotes/route.ts` | guest owner cookie | JSON | `/api/v1/quotes` | checkout quote-lock flow | Create price quote for lines | OK |
| `POST,DELETE /api/v1/holds` | `api/v1/holds/route.ts` | guest owner cookie | JSON | `/api/v1/holds` | **no direct UI caller found in components read** (orders create holds server-side) | Atomic unit hold / release | ORPHAN-ish |
| `GET,POST /api/v1/orders` | `api/v1/orders/route.ts` | guest owner / customer | JSON ar/en | `/api/v1/orders` | account (GET), checkout (POST) | List own orders; create order from quote/items + hold | OK |
| `GET /api/v1/orders/[id]` | `api/v1/orders/[id]/route.ts` | owner / phone-match / staff | JSON ar/en | `/api/v1/orders/EG-2026-12345?phone=...` | track page | Order detail with ownership verification | OK |
| `POST /api/v1/orders/[id]/payment-attempts` | `api/v1/orders/[id]/payment-attempts/route.ts` | owner/admin | JSON ar/en | `/api/v1/orders/<id>/payment-attempts` | checkout simulator | Simulated payment attempt, idempotent; 503 if simulator not allowed | Demo-only by design |
| `POST /api/v1/webhooks/payments/simulator` | `api/v1/webhooks/payments/simulator/route.ts` | external simulator | JSON | `/api/v1/webhooks/payments/simulator` | external/test only; no UI caller | Process simulated payment webhook; 403 in prod unless demo | ORPHAN-ish by design; no signature check seen in handler, gated by env only |
| `GET,POST /api/v1/bookings` | `api/v1/bookings/route.ts` | guest owner / customer | JSON | `/api/v1/bookings` | book page (POST), account (GET) | List own bookings; create booking atomically | OK |
| `GET,PATCH /api/v1/bookings/[id]` | `api/v1/bookings/[id]/route.ts` | owner / token / admin,sales | JSON | `/api/v1/bookings/<id>` | account/flow (assumed) | Booking detail; reschedule/cancel | OK |
| `GET /api/v1/branches/[id]/slots` | `api/v1/branches/[id]/slots/route.ts` | public | JSON | `/api/v1/branches/seyouf/slots?date=2026-12-30` | book page (hard-coded `seyouf`) | Available slots for date (Africa/Cairo) | OK |
| `POST /api/v1/bridal/suggestions` | `api/v1/bridal/suggestions/route.ts` | guest | JSON | `/api/v1/bridal/suggestions` | BridalBuilderClient regenerate | 3 shabka proposals by budget/taste/pins | OK |
| `GET,POST /api/v1/bridal/sets` | `api/v1/bridal/sets/route.ts` | guest owner cookie | JSON | `/api/v1/bridal/sets` | bridal builder save/share, account (GET) | Save set, optional 7-day share token | OK |
| `GET,POST,DELETE /api/v1/share/[token]` | `api/v1/share/[token]/route.ts` | token guest; DELETE owner only | JSON ar/en | `/api/v1/share/<token>` | ShareViewClient vote; builder revoke | View (410 revoked/expired), vote, revoke | OK |
| `GET,POST /api/v1/services` | `api/v1/services/route.ts` | guest | JSON, ar messages | `/api/v1/services` and `/api/v1/services?certificate=<code>` | ServiceRequestForm (custom/repair/exchange/contact), certificate verify (GET) | Create service request; certificate lookup | OK; dual-purpose endpoint |
| `GET /api/v1/admin/overview` | `api/v1/admin/overview/route.ts` | staff RBAC | JSON | `/api/v1/admin/overview` | admin page load | KPIs, orders, bookings, proposals, units, audit | OK |
| `POST /api/v1/admin/bookings` | `api/v1/admin/bookings/route.ts` | admin/sales + branch access | JSON ar errors | `/api/v1/admin/bookings` | admin bookings tab | Check-in; convert booking to POS order + deposit once | OK |
| `PATCH /api/v1/admin/orders` | `api/v1/admin/orders/route.ts` | admin/sales/finance | JSON ar errors | `/api/v1/admin/orders` | admin orders tab | Order status transitions (guarded) | OK |
| `GET,POST,PATCH /api/v1/admin/products` | `api/v1/admin/products/route.ts` | admin/inventory/content | JSON | `/api/v1/admin/products` | admin products tab | List/create/archive/feature products | OK |
| `POST /api/v1/admin/rates` | `api/v1/admin/rates/route.ts` | admin/pricing; approve admin-only, maker≠checker | JSON ar errors | `/api/v1/admin/rates` | admin prices tab | Propose/approve rate, pause/resume pricing | OK |
| `POST /api/v1/admin/reset` | `api/v1/admin/reset/route.ts` | admin; disabled in prod unless demo | JSON | `/api/v1/admin/reset` | admin sidebar | Reseed demo data | Demo-only by design |

## 3) Links in `src/components` (14 files)

| component | outbound routes / calls |
|---|---|
| `SiteShell.tsx` | `/admin`, `/{m}/{l}/pricing-methodology`, `/prices`, home, `switchLangPath` (same path other locale), `switchMarketPath` (eg↔sa), `/compare`, `/wishlist`, `/account`, `/cart`, search → `/search?q=` or `/shop`, nav: `/bridal/builder`, `/jewelry/bands`, `/gifts/finder`, `/bullion/bars`, `/prices`, `/book`, `/size-guide`, `/learn`; mega-menu: `/shop`, 9× `/jewelry/*`, `/shop?karat=24/21/18/14`, `/bullion/bars|coins|compare|planner`, `/bridal/builder`, `/gifts/finder`, `/custom`, `/engraving`, `/exchange`, `/repairs`, `/certificates/verify`; footer: shop/bridal/bullion/compare, prices/pricing/calculators/book/track/certificates, 5× `/policies/*`, `/contact`, lang/market switch, `/admin`; mobile nav: home/shop/bridal-builder/wishlist/account |
| `ProductCard.tsx` | `/{m}/{l}/products/{slug}` (image + title); wishlist/compare toggles (no route) |
| `CatalogClient.tsx` | Same-path filter/pagination via `router.push(pathname?...)`; renders ProductCard |
| `ProductDetailClient.tsx` | Breadcrumb home/shop/`jewelry|bullion/{category}`; `/certificates/verify?code=`, `/size-guide`, `/checkout?buyNow=...`, `/book?service=piece_tryon&productId=&variantId=`, set-component `/products/{slug}`, external `https://wa.me/201274777793?text=...`; API: `POST /api/v1/cart`, `POST /api/v1/alerts` |
| `BridalBuilderClient.tsx` | `/cart`, `/book?service=bridal_tryon`, generated `/{m}/{l}/share/{token}`; API: `POST /api/v1/bridal/suggestions`, `POST /api/v1/bridal/sets`, `DELETE /api/v1/share/{token}`, `POST /api/v1/cart` |
| `BullionPlannerClient.tsx` | `/products/{slug}` per planned item |
| `HomeBudgetForm.tsx` | `/shop?minPrice=&maxPrice=` |
| `HomeFeaturedTabs.tsx` | No direct link; renders ProductCard |
| `GoldCalculatorClient.tsx` | No links/calls (pure calculator) |
| `PriceAlertForm.tsx` | API `POST /api/v1/alerts` |
| `ServiceRequestClient.tsx` | API `POST /api/v1/services`; **all labels Arabic hard-coded** |
| `ShareViewClient.tsx` | `/bridal/builder` fallback; API `POST /api/v1/share/{token}` (vote) |
| `StoreProvider.tsx` | API `GET /api/v1/cart` (count); wishlist/compare in localStorage |
| `BrandEmblem.tsx` | No links (SVG logo) |

## 4) Sitemap / robots / middleware

- **Middleware: none.** Locale/market validation happens in `[market]/[locale]/layout.tsx` (`notFound()`), root `/` redirects in page code. No auth middleware; admin/API auth is per-handler.
- **Sitemap** (`src/app/sitemap.ts` → `/sitemap.xml`): 18 paths × 2 locales = **36 URLs**, `eg` only (no `sa`), base `APP_URL` or `https://ehab-gold.vercel.app`, alternates `ar-EG`/`en-EG`, `lastModified = now` on every generation.
  Paths: `""`, `/shop`, `/prices`, `/pricing-methodology`, `/bridal`, `/bullion/bars`, `/bullion/compare`, `/bullion/planner`, `/calculators/gold`, `/gifts/finder`, `/learn`, `/branches`, `/contact`, `/custom`, `/engraving`, `/exchange`, `/repairs`, `/size-guide`.
- **Robots** (`src/app/robots.ts`): demo mode disallows all; otherwise allow `/`, disallow `/admin`, `/api/`, `/*/cart`, `/*/checkout`, `/*/account`, points to sitemap.

## 5) Orphan / broken / risky — flagged

1. **BROKEN in sitemap: `/eg/ar/branches` and `/eg/en/branches`** — sitemap lists `/branches` but only `branches/[slug]/page.tsx` exists, no index; expected 404. Correct branch URL in UI is `/branches/seyouf`, which is **not** in the sitemap.
2. **Sitemap gaps:** no jewelry categories, no products, no learn articles, no policies, no `/book`, no `/branches/seyouf`; includes `/bridal` which only redirects to `/bridal/builder` (redirect in sitemap).
3. **Soft-404s:** `jewelry/[category]` and `bullion/[category]` accept any slug and render an empty catalog (200); `branches/[slug]` ignores slug and always shows the first branch (200 for any slug, duplicate content). Contrast: `learn/[slug]` and `policies/[slug]` correctly `notFound()`.
4. **Orphan-ish pages:** `/bridal` (sitemap-only entry, redirect), `/orders/[id]/confirmation` (checkout-flow only), `/share/[token]` (private generated link, by design), extra DB `policies/[slug]`/`learn/[slug]` beyond footer/home links (learn has index, policies has none).
5. **Weak-entry pages:** `/calculators/gold`, `/track`, `/contact` (footer only); `/custom` (mega-menu only); services generally mega-menu/home only.
6. **Arabic-only pages under `/en/` URLs:** `track`, `contact`, `custom`, `engraving`, `repairs`, `size-guide`, exchange headings/form, `ServiceRequestForm` everywhere, `/admin`. English visitors land on Arabic content with no notice.
7. **Admin exposure:** `/admin` linked publicly in demo ribbon + footer on every page (APIs still enforce RBAC). Fine for demo, remove before production.
8. **Confirmation privacy:** `orders/[id]/confirmation` page shows order by id/order-number with no ownership check in the page, while the orders API requires owner/phone/staff. Anyone guessing/knowing an order number can view it.
9. **Orphan-ish APIs (no UI caller found):** `GET /api/v1/catalog`, `POST/DELETE /api/v1/holds`, `POST /api/v1/auth/register` (no register form found), simulator webhook (external by design), cron (external by design).
10. **Dead-end:** `/engraving` preview has no onward CTA (no order/book/link out).
11. **Market switch:** SiteShell links every page to `sa` preview market; sitemap/robots only cover `eg`; checkout/orders hard-code `eg`/EGP in API handlers, so `sa` is display-preview only.
12. Not verified live: actual HTTP status of `/branches`, seed slugs (`solitaire-classic-sample`, learn/policy slugs), and checkout→confirmation navigation were inferred from code, not exercised (read-only task).
