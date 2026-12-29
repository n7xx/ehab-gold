# Environment setup

See .env.example for every variable. Mandatory in production: APP_URL, AUTH_SECRET
(32+ chars), CRON_SECRET, DATABASE_URL (managed PostgreSQL), DEMO_MODE=false.
Gold: GOLD_API_PROVIDER=gramaty (no key). Optional GOLD_API_KEY for a second source.
Payments: PAYMENT_MODE=hosted_gateway plus provider keys; until then online payment
is disabled and the simulator cannot run outside demo mode.
Storage/email/WhatsApp variables are required only when those integrations go live.
Set values in Vercel Project Settings, never in Git.
