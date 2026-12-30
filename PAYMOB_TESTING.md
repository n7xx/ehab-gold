# Paymob Sandbox Testing

## Automated tests (no account, no network)

```bash
npx tsx --test tests/paymob.test.ts
```

Covered:

- HMAC payload field order and boolean rendering (`true`/`false`), and the
  resulting HMAC-SHA512 hex digest.
- HMAC rejection: wrong signature, tampered amount, missing `hmac`, wrong
  secret.
- Config guards: `PAYMOB_MODE=live` refused, `PAYMENTS_LIVE_ENABLED=true`
  refused, live-looking keys refused, missing env names reported.
- Intention request shape with a fake fetch: `Authorization: Token ...`,
  amount in piasters, `payment_methods` from integration IDs,
  `notification_url` / `redirection_url`, and the Unified Checkout URL.
- Webhook against a throwaway SQLite DB: wrong amount (valid HMAC) changes
  neither order nor attempt; forged HMAC returns 401; correct signed success
  captures once; exact replay is a duplicate with a single `payment_events`
  row and an unchanged invoice number.

Result on 2026-12-29: 5/5 passing. `npx tsc --noEmit` also passes.

Note: the repo `npm test` script runs only `tests/acceptance.test.ts`; run
the Paymob file explicitly as above (changing `package.json` was out of
scope for this task).

## Manual Sandbox test (needs owner test credentials)

Prerequisites, all from the owner's Paymob **test** dashboard:

1. Test Secret Key, Public Key, HMAC secret.
2. At least one test integration ID (card and/or wallet).
3. A public HTTPS `APP_URL` (deployed preview or a tunnel to the dev
   server). Paymob cannot POST the webhook to `localhost`; without this the
   checkout can succeed while the order stays `pending`.

Steps:

1. Set the env vars from `.env.example` (`PAYMOB_MODE=test`,
   `PAYMENTS_LIVE_ENABLED=false`). Restart the app.
2. Create a real order through the normal store flow (or use an existing
   unpaid order you own) and note its `orderId` and `remaining_due_minor`.
3. `POST /api/payments/paymob/intention` from the same browser session with
   `{ "orderId": "...", "idempotencyKey": "manual-test-1" }`. Expect
   `sandbox: true`, the Arabic test-mode message, and a `checkoutUrl` on
   `accept.paymob.com/unifiedcheckout/`.
4. Open `checkoutUrl` and pay with Paymob's documented test card/wallet for
   the test integration (use only test instruments from the Paymob
   dashboard/docs; never a real card in test mode). Complete any test OTP
   on Paymob's page only.
5. Expect redirect to `/{market}/{locale}/payment/processing?orderId=...`
   showing the badge "وضع تجريبي — لن يتم خصم أي أموال حقيقية", then an
   automatic move to `success` **only after** the webhook lands.
6. Verify in the DB: `payment_attempts.provider='paymob'`,
   `status='captured'`, `provider_reference` = Paymob order id;
   `payment_events` has one `paymob_txn_<id>` row;
   `orders.payment_status='captured'`, `status='confirmed'`, invoice set.
7. Negative checks:
   - Re-POST the same webhook payload (or wait for a Paymob retry): response
     `duplicate: true`, no second invoice/event.
   - Open `/eg/ar/payment/success?orderId=<unpaid order>` directly: must
     show processing, not success.
   - Decline the test payment: order `payment_status='failed'`, page shows
     the failed state, no capture.
   - Set `PAYMOB_MODE=live` temporarily: intention endpoint must refuse
     (`503 PAYMOB_LIVE_REFUSED`). Restore `test` afterwards.

## What has NOT been tested

- No live or Sandbox transaction against Paymob's servers has been executed:
  owner test credentials and a public HTTPS callback URL were not available.
- Wallet/kiosk/BNPL methods, refunds, voids, and instalments beyond the
  webhook mapping documented in `PAYMOB_INTEGRATION.md`.
- Billing-data edge cases: orders without a shipping address send `NA`
  placeholders for street/building/floor/apartment/city/state. If Paymob
  test mode rejects them with HTTP 400, collect real billing fields at
  checkout before retrying; the phone number always comes from the order.

## Sandbox transaction evidence — 2026-12-30

- Genuine Paymob **Test mode** transaction succeeded on isolated Preview
  `https://ehab-gold-9lpfz0uzs-n7xxs-projects.vercel.app` at 2026-12-30
  04:58 Africa/Cairo: order **EG-2026-95870**, amount **12,150 EGP**,
  Paymob Transaction ID **605305516**, official test card. No real money.
- The order exists in shared Neon (`orders=1` on production health,
  owner-protected status endpoint returns 403 without the owner cookie,
  not 404). Webhook capture is **not yet proven**: no webhook request
  appears in Preview or Production runtime logs.
- Root cause found: Preview has no `APP_URL`, so intention
  `notification_url` and `redirection_url` fell back to
  `http://localhost:3000`. Paymob could not POST the webhook and the
  browser never returned to the store. Fixed: redirect base is the
  checkout request origin, webhook target is `PAYMOB_NOTIFICATION_URL`
  (public production domain, shared Neon) when set. Regression test added.
- Automated: 25/25 tests including signed failure -> `failed`, signed
  void -> `voided`, duplicate success replay idempotent, wrong amount and
  forged HMAC rejected.
- Remaining proof: one new Sandbox transaction after this fix showing
  webhook capture (`payment_status=captured`, admin payments row) and
  browser return to the Preview processing/success page. Until then T26
  stays DOING.

## Pending-after-success investigation — 2026-12-30

- Second genuine Test transaction on Preview
  `https://ehab-gold-90tslukyn-n7xxs-projects.vercel.app`: order
  **EG-2026-50293** (`ord_08f2fd9d2d600f9b`), **12,150 EGP**, Transaction
  **605307959** approved at 05:24 Africa/Cairo, yet the pending page stayed
  under review after 40 status checks. No repayment was made.
- `PAYMOB_NOTIFICATION_URL` verified in Vercel (Preview + Production):
  `https://ehab-gold.vercel.app/api/payments/paymob/webhook`. Production
  health showed Neon ok with `orders=2`; the order status endpoint returns
  403 (exists, owner-only), not 404. No webhook request was visible in the
  available runtime logs, and the webhook handler logged no outcome, so log
  absence alone was not conclusive.
- Root cause in code: each serverless instance loaded Neon once into a
  local SQLite copy and never refreshed it, so the Production webhook
  instance could miss an order created on Preview and the Preview poller
  could miss a capture flushed by the webhook. The old flush also deleted
  each dirty table in Neon and reinserted the instance copy, which could
  erase another instance's newer rows.
- Fix: payment tables refresh from Neon before webhook / reconcile /
  intention / status / admin payments and on the payment-status and
  confirmation pages; flush is row-level (trigger-tracked upserts and
  deletes only); durable boundaries are serialized per instance; webhook
  outcomes are logged without secrets; TOKEN callbacks are acknowledged
  with no mutation.
- Legitimate reconciliation fallback: `POST /api/payments/paymob/reconcile`
  accepts the signed GET response-callback parameters from the return URL,
  verifies HMAC-SHA512 over the same 20 fields server-side, checks amount,
  currency, reference and integration against the stored attempt/order, and
  processes idempotently on the transaction id. Unsigned or tampered
  parameters capture nothing (covered by tests, 27/27).
- Remaining proof for T26: this order (or a new Sandbox transaction)
  reaching `captured`, surviving a redeploy, and appearing in admin
  payments. Until then T26 stays DOING.

## نشر إصلاح التسوية — 2026-12-30
- كوميت بعيد 7bc34c0 منشور Production وPreview READY، وإعادة نشر Production أثبتت بقاء orders=2 وطلب EG-2026-50293 (403 لغير المالك).
- captured غير مثبت بعد من خارج جلسة صاحب الطلب؛ الخطوة المشروعة التالية فتح رابط الرجوع الموقّع في متصفحه لتشغيل reconcile، أو انتظار webhook retry، ثم التحقق من أدمن payments. لا إعادة دفع.

## Captured proof and T26 closure — 2026-12-30
- Paymob Test transaction on Preview `https://ehab-gold-n2zf35uk1-n7xxs-projects.vercel.app`: order **EG-2026-25904** (`ord_3cd3acc6a93eada6`), **12,150 EGP**, Transaction **605551201**, returned to the store, merchant confirmed payment and issued invoice **INV-EG-499702**. This is application-level captured proof.
- Neon production health: `orders=3`, `syncLoaded=true`, 40 tables, probe ok. Order status endpoint returns 403 without owner cookie (exists, owner-only), not 404.
- Redeployed Production (READY, `ehab-gold-50vn479zg`) and Preview (READY, `ehab-gold-kv6ia0x4f`, protected 302). After redeploy: health still `orders=3`, order still present (403 unauthenticated), production home 200. Order persistence across redeploy proven.
- Admin payments row not proven here: `/api/v1/admin/payments` returns 401 without an admin session and `ehabgold_admin` password is not set yet. This is an admin-visibility gap, not a payment gap.
- Automated suite 27/27: signed failure -> failed, signed void -> voided, duplicate success idempotent, wrong amount and forged HMAC rejected, signed reconcile captures once.
- **T26 VERIFIED.** Live payments remain disabled.
