# Paymob Integration (Sandbox / Test Mode Only)

Status: implemented for **Sandbox only**. No live payment can run from this
code path: `PAYMOB_MODE` must be `test`, `PAYMENTS_LIVE_ENABLED` must be
`false`, and live-looking keys are refused at runtime. No real Paymob
transaction has been executed yet; that requires the owner's test
credentials (see "Blocker" below).

## Verified Paymob facts used

Source: Paymob developer documentation (developers.paymob.com) via Paymob's
official integration reference, checked 2026-12-29.

- Egypt base URL: `https://accept.paymob.com` (test/live share the base URL;
  the keys and integration IDs decide the mode).
- Create intention: `POST /v1/intention/` with header
  `Authorization: Token <SECRET_KEY>` and `Content-Type: application/json`.
- `amount` is in piasters (cents); `currency` is `EGP`;
  `payment_methods` is an array of integration IDs (integers).
- `billing_data` is required in practice and must include `phone_number`.
- `special_reference` is our internal reference, returned in the callback as
  `merchant_order_id`. We send the `payment_attempts.id`.
- `notification_url` receives the server-to-server POST callback and must be
  a public HTTPS URL (Paymob cannot call localhost).
- `redirection_url` is where the browser returns; it is **not** proof of
  payment and is never trusted for order state.
- The intention response contains `client_secret` (single-use), `id`, and
  `intention_order_id`.
- Unified Checkout URL:
  `{base}/unifiedcheckout/?publicKey=<PUBLIC_KEY>&clientSecret=<client_secret>`
- Webhook: POST body `{ type, obj }`, signature in the `hmac` query
  parameter. HMAC-SHA512 hex, keyed with the HMAC secret, over the
  concatenation (no separators) of these `obj` values in order:
  `amount_cents, created_at, currency, error_occured,
  has_parent_transaction, id, integration_id, is_3d_secure, is_auth,
  is_capture, is_refunded, is_standalone_payment, is_voided, order.id,
  owner, pending, source_data.pan, source_data.sub_type, source_data.type,
  success`. Booleans render as `true`/`false`. Compared in constant time.

## Code map (all new files; checkout/admin/globals untouched)

| File | Purpose |
| --- | --- |
| `src/services/payments/paymob-config.ts` | Env config, sandbox-only guards, missing-env reporting (names only) |
| `src/services/payments/paymob-hmac.ts` | HMAC payload building + constant-time verification |
| `src/services/payments/paymob-client.ts` | Create intention, build Unified Checkout URL |
| `src/services/payments/paymob-webhook.ts` | Verify then process webhook against existing tables |
| `src/app/api/payments/paymob/intention/route.ts` | `POST` create Sandbox intention for an owned order |
| `src/app/api/payments/paymob/webhook/route.ts` | `POST` Paymob callback (`?hmac=...`) |
| `src/app/api/payments/paymob/status/route.ts` | `GET` owner-only status for the processing page poll |
| `src/app/[market]/[locale]/payment/[status]/page.tsx` | Arabic premium status pages (processing/success/failed/pending/cancelled/expired) with the test-mode badge |
| `src/app/[market]/[locale]/payment/PaymentStatusPoller.tsx` | Polls status until the webhook confirms |
| `tests/paymob.test.ts` | Unit/integration tests (no network) |

## Flow

1. Client calls `POST /api/payments/paymob/intention` with `{ orderId,
   idempotencyKey?, market?, locale? }`. Same-origin, rate-limited, and the
   caller must own the order (guest owner token, account owner, or staff).
2. Amount and currency are read from `orders.remaining_due_minor` /
   `orders.currency` on the server (EGP only, not already captured). The
   client never supplies an amount.
3. A `payment_attempts` row is inserted (`provider='paymob'`,
   `status='pending'`, unique `idempotency_key`). Replaying the same key
   returns the existing attempt without creating a second charge; the
   single-use `client_secret` is never stored, so a replay cannot rebuild a
   checkout URL and the client must start a new attempt for a fresh link.
4. The intention is created server-side with
   `notification_url = {APP_URL}/api/payments/paymob/webhook` and
   `redirection_url = {APP_URL}/{market}/{locale}/payment/processing?orderId=...`.
   `provider_reference` stores `intention_order_id` (fallback: intention id).
   The order is marked `payment_status='pending'`.
5. The browser is sent to the Unified Checkout URL. Card/wallet entry and
   any OTP happen entirely on Paymob's hosted page.
6. Paymob POSTs the webhook. We verify HMAC first, resolve the attempt by
   `merchant_order_id` (= attempt id) or `provider_reference` (= Paymob
   order id), then verify amount (piasters), currency, integration ID, and
   reference against the stored attempt/order **before any order update**.
   A mismatch writes an audit-only `payment_events` row
   (`paymob.amount_mismatch`) and changes neither order nor attempt.
7. Valid events go through the existing `processPaymentWebhook()` in
   `src/lib/store-service.ts`, which deduplicates on
   `(provider, provider_event_id)` in `payment_events`
   (`paymob_txn_<transaction id>`), so Paymob retries are idempotent.
   Mapping: `success && !pending` -> captured, `pending` -> pending,
   `is_voided` -> cancelled, otherwise failed. Refund callbacks are
   audit-only in this phase (no mutation).
8. The processing page polls the owner-only status endpoint and only shows
   success after the webhook has set `payment_status='captured'`. Opening
   `/payment/success` directly, or returning via `redirection_url`, never
   displays success without a captured order.

## Database integration (no schema change)

Uses the existing tables as-is from `src/lib/db.ts`:
`orders`, `payment_attempts`, `payment_events` (unique
`(provider, provider_event_id)`), plus the existing capture side effects in
`processPaymentWebhook()` (unit sale, invoice number, outbox event).

Known integration points left for a later, separately approved change
(outside this task's allowed files):

- `processPaymentWebhook()` writes a simulator-worded Arabic
  `failure_reason` for failed attempts regardless of provider.
- It does not update `payment_attempts.status` for pending/cancelled events
  (only captured/failed), so a voided Paymob attempt can remain `pending`
  in the attempts table while the order shows `voided`.
- The current checkout page does not call the new intention endpoint yet;
  wiring the "pay with Paymob (test)" button into checkout is a separate
  step, as is any admin display of Paymob attempts.

## Environment variables

See `.env.example` (names only, no secrets): `PAYMOB_MODE=test`,
`PAYMENTS_LIVE_ENABLED=false`, `PAYMOB_BASE_URL=https://accept.paymob.com`,
`PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`,
`PAYMOB_INTEGRATION_IDS` (comma-separated) or
`PAYMOB_INTEGRATION_ID_CARD` / `_WALLET` / `_KIOSK`. `APP_URL` must be the
public HTTPS origin for the webhook to arrive; with localhost the intention
response flags `webhookUnreachable: true` and orders will stay pending.

## Blocker for a real Sandbox transaction

The owner's Paymob **test** credentials are required and were not available:
test Secret Key, Public Key, HMAC secret, and at least one test integration
ID, plus a public HTTPS `APP_URL` (deployed preview or tunnel) so the
webhook can be received. Until then the intention endpoint returns
`503 PAYMOB_NOT_CONFIGURED` with the exact missing env names, and no Sandbox
transaction is claimed.
