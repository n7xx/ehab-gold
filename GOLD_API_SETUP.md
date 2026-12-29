# Gold API setup

Primary source: Gramaty Egyptian market API (https://gramaty.app/api), free, no key,
CC BY 4.0 with attribution shown on the prices page. Updates every minute during
market hours 11:00-23:59 Africa/Cairo. Server-side only, at most one request/minute,
deduplicated; Vercel Cron hits /api/cron/gold-prices with CRON_SECRET (needs Vercel Pro
for per-minute cron, otherwise the stale-read refresh covers it).
Mapping: Gramaty buy = customer pays shop = our sell; Gramaty sell = shop pays customer = our buy.
Validation rejects implausible jumps over 10% vs the previous live snapshot.
Recommended second source for cross-check: goldApi.dev Basic (USD 8/mo) or an iSagha
commercial feed agreement (iSagha has no documented public API; do not scrape).
GoldAPI.io/Metals.Dev are global spot only, not Egyptian market prices.
