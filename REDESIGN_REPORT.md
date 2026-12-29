# EHAB GOLD — Luxury Redesign Report (2026-12-29)

Direction: quiet Egyptian luxury. Obsidian and midnight dark surfaces,
champagne and royal gold used for hierarchy only, ivory and pearl editorial
light for browsing. Headings in Amiri, the naskh face in the spirit of the
Al-Azhar font the owner chose. Body stays IBM Plex Sans Arabic. No logo,
brand, business logic, API, pricing, cart, checkout, booking, admin, or
live gold-price behavior was changed.

## Screenshot to component mapping

| # | Screenshot | Problems found | Implemented |
|---|---|---|---|
| 1 | Header and ticker | Flat black bars, weak brand hierarchy, plain search box | Glass obsidian sticky header, gold hairline, Amiri brand name, letter-spaced EHAB GOLD, gold-bordered search with focus state, pulsing live dot, tabular ticker numerals |
| 2 | Live rate cards | Pale generic cards, price not dominant | Dark glass financial-instrument cards, radial gold light, large tabular prices, buy/sell meta row, hover lift |
| 3 | Shop by category | Plain image tiles, small labels | Editorial 4:5 imagery, slow zoom on hover, Amiri category titles, gold counts, lift and hairline frame |
| 4 | New arrivals and product cards | Heavy borders, generic badges, weak price hierarchy | Borderless-feel pearl cards, 4:5 media zoom, glass wishlist/compare actions, gold gradient badges, dominant tabular price, emerald availability |
| 5 | Bridal builder section | Flat dark block, plain steps | Radial gold lighting on obsidian, framed editorial image with hover zoom, numbered gold step markers with hairline separators |
| 6 | Shop by budget | Beige box, default inputs | Refined panel, gold focus rings, tabular inputs, consistent luxury buttons and range pills |
| 7 | Bullion comparison table | Generic table, weak header | Obsidian header with champagne text, hairline rows, hover tint, tabular numerals, framed wrap |
| 8 | Services cards | Plain white boxes | Pearl panels, soft layered shadow, Amiri headings, gold link affordance |
| 9 | Branch visit | Large empty beige area, demo visual dominates | Editorial split kept, framed image, sticky-style panel language, clear open-now state and booking actions |
| 10 | Sample invoice and guides | Dense rows, weak totals | Panel hierarchy, tabular amounts, dynamic live metal value, guide cards with hover affordance |
| 11 | FAQ | Bare rows | Centered measure, larger questions, hairline separators, readable answers |
| 12 | Footer | Flat black, small links | Radial gold glow, Amiri column headings, generous line height, gold hover, refined bottom bar |
| 13 | Product details | Purchase panel plain, price not dominant | Sticky purchase panel on desktop, dominant price, gold primary action, dark secondary, trust notes, breadcrumb refinement |
| 14 | Related products | Same card issues as #4 | Same premium product card system |
| 15 | Primary navigation | Plain text row | Amiri nav labels, animated gold underline, active and expanded states |

## Design system

Tokens added: obsidian `#080808`, midnight `#0D0D0F`, graphite `#202023`,
royal gold `#C9A45C`, soft gold `#E8D2A2`, light champagne `#F3E5CB`,
pearl `#FDFCF9`, warm beige `#EDE7DC`, gold hairline, glass dark, luxury
shadows. Existing tokens preserved. Motion: 160 to 300ms micro
interactions, 650ms reveals, 900ms image zoom, 14s hero settle, all with
`cubic-bezier(0.22, 1, 0.36, 1)` and reduced-motion support. Focus rings
are gold and visible. Touch targets reach 48px on mobile buttons.

## Homepage

Hero headline is now "ذهب يليق بحكايتك" with cinematic scrim, radial gold
light, slow image settle, and two clear actions: build the shabka and
discover the collection. Live market, categories, new arrivals, bridal,
budget, bullion, services, branch, invoice transparency, FAQ, and footer
all use the new system.

## Honest limits

- Product and branch imagery is still demo imagery. Real photography is
  required before commercial launch; no product was replaced with an
  inaccurate generated alternative.
- The ounce price has no live source yet, so it is not invented.
- Checkout, payment, account, search, cart, booking, and admin keep their
  existing behavior and received the shared component system. Deeper
  journey rebuilds (slide-out bag, three-step checkout, instant search,
  guided bridal steps) remain pending work, not claimed as done.
- Lighthouse was not re-measured after this layer in this pass; previous
  measured scores stand in PERFORMANCE_REPORT.md until re-measured on the
  deployed URL.
