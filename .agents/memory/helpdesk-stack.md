---
name: Helpdesk TI stack
description: Key architecture decisions and gotchas for the Helpdesk TI project.
---

## The rule
This project uses Node.js built-in SQLite (`node:sqlite`, `DatabaseSync`) — NOT Drizzle ORM or PostgreSQL. `@workspace/db` is intentionally absent from api-server.

**Why:** The original ZIP used SQLite for simplicity (no external DB process). All schema/seed is in `artifacts/api-server/src/lib/database.ts`.

**How to apply:** Never add `@workspace/db` or `drizzle-orm` back to api-server. The `--experimental-sqlite` flag is required in the `start` script.

## Express 5 early-return pattern
In Express 5 route handlers, `return res.status(400).json(...)` causes TS7030. Fix: use `{ res.status(400).json(...); return; }` with explicit `: void` return type annotation.

**Why:** Express 5 tightened the handler return type; returning a Response object fails strict TypeScript.

## pptxgenjs
Must be installed as a direct dependency on `@workspace/helpdesk` — it is not in the workspace catalog.

## Baileys peer dep warning
`sharp` peer dep warning from `@whiskeysockets/baileys` is safe to ignore for this use case (QR code + text only, no image processing). `protobufjs` build scripts blocked by pnpm sandbox — runtime works fine.

## WhatsApp QR pairing
On first start, the server generates a QR code viewable at `GET /api/whatsapp/qr`. The bot stores session in-memory; restart clears the session and requires re-pairing.
