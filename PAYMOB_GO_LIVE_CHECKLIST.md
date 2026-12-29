# Paymob Go-Live Checklist (NOT approved yet)

Current state: **Sandbox only.** `PAYMOB_MODE=test`,
`PAYMENTS_LIVE_ENABLED=false`, live mode and live-looking keys are refused
in code. Nothing in this list has been done or approved. Going live needs a
separate explicit owner decision plus the code change that lifts the
sandbox-only guards; flipping env vars alone will not enable live payments.

## Owner / business

- [ ] Owner approves enabling real payments in writing, with the exact
      payment methods (card, wallet, kiosk, BNPL) and currencies.
- [ ] Paymob merchant account activated for live mode; live integration IDs
      issued per method and confirmed EGP.
- [ ] Fees, settlement schedule, refund/void policy, and chargeback process
      agreed with Paymob and reflected in store policies (Arabic + English).
- [ ] Tax/invoicing treatment of online payments confirmed with the
      accountant; invoice numbering reviewed.

## Credentials and configuration

- [ ] Live Secret Key, Public Key, HMAC secret stored only in the hosting
      provider's secret env (never in git, chat, or screenshots).
- [ ] Code change reviewed that replaces the sandbox-only guards with an
      explicit live gate (mode + flag + key-prefix checks kept), merged and
      deployed through the normal process.
- [ ] `APP_URL` set to the production HTTPS origin; webhook URL registered/
      verified as `{APP_URL}/api/payments/paymob/webhook`.
- [ ] Test-mode badge removed from payment pages for live, and checkout
      copy updated so customers are not told it is a test.

## Product wiring still missing

- [ ] Checkout page button/flow calling `POST /api/payments/paymob/intention`
      (not wired in the Sandbox phase), including retry with a fresh
      idempotency key and clear pending/failed UX in Arabic and English.
- [ ] Real billing fields collected when Paymob requires them (no `NA`
      placeholders in live).
- [ ] Admin visibility for Paymob attempts/events, mismatch
      (`paymob.amount_mismatch`) review queue, and manual reconciliation.
- [ ] Provider-aware `failure_reason` and attempt-status updates for
      pending/cancelled in `processPaymentWebhook()`.
- [ ] Refund/void flows designed, approved, and tested (currently
      audit-only for refunds).
- [ ] Expired-intention handling: status page exists, but automatic expiry
      of stale pending attempts/orders is not implemented.

## Verification before first real charge

- [ ] Full Sandbox run on a public HTTPS preview: success, decline,
      pending, duplicate webhook, wrong-amount mismatch, direct
      `/payment/success` visit on an unpaid order.
- [ ] Webhook HMAC verified against a real Paymob callback payload.
- [ ] Load/race check: double-click pay, two tabs, webhook arriving before
      redirect, redirect arriving before webhook.
- [ ] Monitoring/alerts on webhook 4xx/5xx, mismatch events, and orders
      stuck in `pending`; runbook for manual reconciliation with Paymob
      dashboard transaction IDs.
- [ ] Database backup/restore verified; payment tables included.
- [ ] One small real transaction by the owner, reconciled end to end
      (order, attempt, event, invoice, settlement), before announcing
      online payment to customers.
- [ ] Rollback plan: how to disable Paymob checkout instantly (env gate)
      without breaking existing orders.
