# Helpdesk TI

Sistema de chamados técnicos com bot WhatsApp — an IT helpdesk ticketing system with a WhatsApp bot for automated ticket creation and a React admin panel.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/helpdesk run dev` — run the React frontend (port 21622)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Default login: **Admin / admin123**

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Node.js built-in SQLite (`node:sqlite`, requires `--experimental-sqlite`)
- WhatsApp: `@whiskeysockets/baileys` 7.0.0-rc13
- Frontend: React + Vite + Wouter + TanStack Query + shadcn/ui + Tailwind CSS
- Charts: Recharts
- PDF export: pptxgenjs
- Validation: Zod (`zod/v4`)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/api-server/src/lib/database.ts` — SQLite schema, init, seed data
- `artifacts/api-server/src/lib/whatsapp.ts` — Baileys WhatsApp bot logic
- `artifacts/api-server/src/lib/auth.ts` — JWT-based auth helpers
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/helpdesk/src/pages/` — React pages (Login, Dashboard, Tickets, TicketDetail, Settings/*)
- `artifacts/helpdesk/src/contexts/AuthContext.tsx` — JWT auth context
- `artifacts/helpdesk/src/lib/api.ts` — typed API client
- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth)

## Architecture decisions

- **SQLite over PostgreSQL**: uses Node.js built-in `node:sqlite` (DatabaseSync) — no external DB process needed, database file lives in the container. Requires `--experimental-sqlite` flag.
- **JWT auth**: tokens stored in `localStorage` as `hd_token`, validated by `Authorization: Bearer` header on every API call.
- **WhatsApp bot**: Baileys connects on startup, generates QR code for pairing. QR is viewable via `/api/whatsapp/qr`. Bot auto-creates tickets from incoming messages.
- **No Drizzle/PostgreSQL**: `@workspace/db` is not used; all DB logic is self-contained in `database.ts`.
- **Wouter routing**: frontend uses Wouter (not React Router) with `BASE_URL` base path for proxy compatibility.

## Product

- **Login page**: username + password auth (default: Admin / admin123)
- **Dashboard**: ticket stats (open/in-progress/resolved/closed), charts by branch/department/category, last-30-days trend, PPTX export
- **Tickets**: list with filters (status, branch, department, category, assignee, search), pagination
- **Ticket Detail**: full ticket view, status updates, comments/replies, assignment
- **Settings**: manage Branches, Departments, Categories, Auto-messages, Users, WhatsApp QR pairing

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- API server must start with `--experimental-sqlite` (already in the `start` script)
- `pptxgenjs` must be a direct dependency of `@workspace/helpdesk` (not in catalog)
- Baileys warns about missing `sharp` peer dep — this is safe to ignore for QR/text only usage
- `protobufjs` build scripts are blocked by pnpm sandbox — ignored, works fine at runtime

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
