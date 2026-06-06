---
name: Dashboard new metrics
description: avgFirstResponseHours, totalReopened, totalTransfers — where they come from
---

## New columns (migrated via addCol)
- `tickets.first_response_at` TEXT — set on first outbound reply in POST /tickets/:id/reply
- `tickets.reopen_count` INTEGER DEFAULT 0 — incremented in PATCH /tickets/:id/status when going from resolved/closed → open/in_progress

## Dashboard queries
- `avgFirstResponseHours`: AVG((julianday(first_response_at) - julianday(created_at)) * 24)
- `totalReopened`: COUNT(*) WHERE reopen_count > 0
- `totalTransfers`: COUNT from activity_log WHERE action='assigned' AND detail LIKE '%atribuído a%'

**Why:** Master prompt required these KPIs but they didn't exist; needed additive migration.
