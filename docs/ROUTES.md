# Routes

Storefront (market/locale): `/eg/ar`, `/eg/en`, `/sa/ar` (SA pricing is indicative only, checkout is EGP).
Key pages: shop, jewelry/[category], products/[slug], prices, bridal + bridal/builder,
bullion/[category] + compare + planner, calculators/gold, cart, checkout, book,
branches/[slug], account, wishlist, compare, search, track, learn, policies/[slug].
Admin: `/admin` (RBAC login, overview, pricing maker-checker, bookings/POS, orders, products, inventory, audit).
API: `/api/v1/*` (catalog, products, rates, quotes, holds, cart, orders, bookings, auth, admin/*).
Cron: `/api/cron/gold-prices` (Bearer CRON_SECRET).
SEO routes: `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`.
