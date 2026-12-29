# Deployment

Vercel project: ehab-gold, framework Next.js, Node 24, root directory = repo root.
Preview first from branch production/ehab-gold-upgrade, verify, then promote.
Env vars per ENVIRONMENT_SETUP.md. Cron in vercel.json refreshes gold prices every
minute (Vercel Pro). SQLite is demo/local only: production needs managed PostgreSQL
before accepting real orders, because Vercel filesystem storage is ephemeral.
Status at writing: Vercel account not yet connected to Muse, so no deployment URL
is claimed yet.
