# Pricing

All money is integer piastres; weights are integer milligrams (field name: micro_grams).
Line total = billable weight x karat sell rate + workmanship + stones + extras - eligible discount.
Supplier all-inclusive bullion never double-charges workmanship. Coupons scoped to
workmanship never touch metal or stones. Quotes lock the rate snapshot for 5 minutes
(GOLD_PRICE_LOCK_DURATION); expired quotes must be refreshed and re-accepted.
Rates come from the Egyptian market feed (see GOLD_API_SETUP.md), never from the client.
Stale or paused rates block new quotes; browsing and appointments stay available.
