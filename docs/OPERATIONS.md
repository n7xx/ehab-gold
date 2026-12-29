# Operations

Gold prices refresh every minute in market hours via Vercel Cron (Pro plan) or the
self-healing stale-read refresh. Admin can pause pricing or approve a manual rate
(maker-checker: proposer cannot approve). Holds expire by TTL with version checks.
Bookings respect slot capacity by attendees. Deposits stay unpaid until a verified
payment settles them, then apply to an order exactly once. Audit log records admin
actions, rate changes, branch access denials and order status changes.
