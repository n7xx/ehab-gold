# Security checklist

Done: simulator blocked outside demo, client-supplied deposits/engraving fees removed,
HMAC-signed guest owner tokens, hashed session ids, secure httpOnly cookies, login and
register rate limits, same-origin checks on admin/auth mutations, security headers,
maker-checker pricing, token fields stripped from API responses, demo accounts gated
behind DEMO_MODE with unique strong passwords, quote/hold ownership checks, stock and
quantity guards, stale-rate purchase blocking.
Pending credentials/infra: real payment webhook signature verification, Redis-backed
rate limiting for multi-instance, MFA, password reset email flow, CSP tuning after
deployment, dependency audit in CI.
