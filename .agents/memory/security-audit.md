---
name: Security & Audit wiring
description: How security headers, rate limiting, and audit logging are wired together
---

## Rules
- `helmet` (CSP disabled) applied at app root before routes
- `authLimiter` 20/15min on `/api/auth/login`; `apiLimiter` 600/15min on `/api`
- `addAuditLog()` is in `lib/database.ts` — called with `{userId, userName, action, entity, entityId, detail, ip}`
- IP captured from `req.ip` (trust proxy enabled)

**Why:** The audit table exists but was never populated; security middleware was completely missing.

**How to apply:** Any new route that mutates data should call `addAuditLog` and import `parseAuthHeader` from `lib/auth` to get the actor.
