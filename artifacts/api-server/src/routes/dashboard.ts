import { Router } from "express";
import { db } from "../lib/database";

const router = Router();

router.get("/dashboard/stats", (_req, res) => {
  const statusCounts = db.prepare("SELECT status, COUNT(*) as count FROM tickets GROUP BY status").all() as Array<{ status: string; count: number }>;
  const counts: Record<string, number> = {};
  statusCounts.forEach(r => { counts[r.status] = r.count; });

  const todayCount = (db.prepare("SELECT COUNT(*) as c FROM tickets WHERE date(created_at) = date('now')").get() as { c: number }).c;
  const totalAll = (db.prepare("SELECT COUNT(*) as c FROM tickets").get() as { c: number }).c;

  // Tempo médio de resolução
  const avgResRow = db.prepare(`
    SELECT AVG((julianday(updated_at) - julianday(created_at)) * 24) as avg
    FROM tickets WHERE status IN ('resolved','closed')
  `).get() as { avg: number | null };

  // Tempo médio de primeira resposta
  const avgFirstRow = db.prepare(`
    SELECT AVG((julianday(first_response_at) - julianday(created_at)) * 24) as avg
    FROM tickets WHERE first_response_at IS NOT NULL
  `).get() as { avg: number | null };

  // Total reabertos
  const reopenedRow = db.prepare(`
    SELECT COUNT(*) as c FROM tickets WHERE reopen_count > 0
  `).get() as { c: number };

  // Total transferências (via activity_log)
  const transfersRow = db.prepare(`
    SELECT COUNT(*) as c FROM activity_log WHERE action = 'assigned' AND detail LIKE '%atribuído a%'
  `).get() as { c: number };

  // Por filial
  const byBranch = db.prepare(`SELECT b.name as label, COUNT(t.id) as count FROM branches b LEFT JOIN tickets t ON t.branch_id = b.id GROUP BY b.id ORDER BY count DESC`).all() as Array<{ label: string; count: number }>;

  // Por departamento
  const byDepartment = db.prepare(`SELECT d.name as label, COUNT(t.id) as count FROM departments d LEFT JOIN tickets t ON t.department_id = d.id GROUP BY d.id ORDER BY count DESC`).all() as Array<{ label: string; count: number }>;

  // Por categoria
  const byCategory = db.prepare(`SELECT c.name as label, COUNT(t.id) as count FROM categories c LEFT JOIN tickets t ON t.category_id = c.id GROUP BY c.id ORDER BY count DESC`).all() as Array<{ label: string; count: number }>;

  // Por cliente (top 15)
  const byClient = db.prepare(`SELECT client_name as label, COUNT(*) as count FROM tickets WHERE client_name IS NOT NULL AND client_name != '' GROUP BY client_name ORDER BY count DESC LIMIT 15`).all() as Array<{ label: string; count: number }>;

  // Por técnico/atendente — inclui volume e tempo médio de resposta
  const byAssignee = db.prepare(`SELECT assignee_name as label, COUNT(*) as count FROM tickets WHERE assignee_name IS NOT NULL GROUP BY assignee_name ORDER BY count DESC`).all() as Array<{ label: string; count: number }>;

  // Tendência últimos 30 dias
  const last30days = db.prepare(`SELECT date(created_at) as day, COUNT(*) as count FROM tickets WHERE created_at >= date('now', '-30 days') GROUP BY day ORDER BY day`).all() as Array<{ day: string; count: number }>;

  // Por status + filial
  const statusByBranch = db.prepare(`
    SELECT b.name as branch, t.status, COUNT(*) as count
    FROM tickets t
    JOIN branches b ON t.branch_id = b.id
    GROUP BY b.id, t.status
    ORDER BY b.name, t.status
  `).all() as Array<{ branch: string; status: string; count: number }>;

  // Tickets em aberto por filial
  const openByBranch = db.prepare(`SELECT b.name as label, COUNT(t.id) as count FROM branches b LEFT JOIN tickets t ON t.branch_id = b.id AND t.status IN ('open','in_progress') GROUP BY b.id ORDER BY count DESC`).all() as Array<{ label: string; count: number }>;

  // Top atendentes por tempo médio de primeira resposta
  const assigneeAvgResponse = db.prepare(`
    SELECT assignee_name as label,
           AVG((julianday(first_response_at) - julianday(created_at)) * 60) as avgMinutes
    FROM tickets
    WHERE assignee_name IS NOT NULL AND first_response_at IS NOT NULL
    GROUP BY assignee_name
    ORDER BY avgMinutes ASC
    LIMIT 10
  `).all() as Array<{ label: string; avgMinutes: number }>;

  res.json({
    totalOpen: counts["open"] ?? 0,
    totalInProgress: counts["in_progress"] ?? 0,
    totalResolved: counts["resolved"] ?? 0,
    totalClosed: counts["closed"] ?? 0,
    totalToday: todayCount,
    totalAll,
    avgResolutionHours: avgResRow.avg ?? null,
    avgFirstResponseHours: avgFirstRow.avg ?? null,
    totalReopened: reopenedRow.c,
    totalTransfers: transfersRow.c,
    byBranch,
    byDepartment,
    byCategory,
    byClient,
    byAssignee,
    assigneeAvgResponse,
    last30days,
    statusByBranch,
    openByBranch,
  });
});

router.get("/dashboard/recent", (_req, res) => {
  const activity = db.prepare(
    `SELECT al.id, al.ticket_id, al.action, al.detail, al.created_at,
            t.ticket_number, t.client_name, t.whatsapp_phone, t.status
     FROM activity_log al
     JOIN tickets t ON al.ticket_id = t.id
     ORDER BY al.created_at DESC
     LIMIT 30`
  ).all() as any[];

  res.json(activity.map(a => ({
    id: a.id,
    ticketId: a.ticket_id,
    ticketNumber: a.ticket_number,
    clientName: a.client_name ?? null,
    whatsappPhone: a.whatsapp_phone,
    action: a.action,
    detail: a.detail ?? null,
    status: a.status,
    createdAt: a.created_at,
  })));
});

router.get("/dashboard/export", (_req, res) => {
  const tickets = db.prepare(`
    SELECT t.ticket_number, t.client_name, t.whatsapp_phone,
           b.name as branch, d.name as department, c.name as category,
           t.description, t.status, t.assignee_name,
           t.reopen_count, t.first_response_at,
           t.created_at, t.updated_at
    FROM tickets t
    LEFT JOIN branches b ON t.branch_id = b.id
    LEFT JOIN departments d ON t.department_id = d.id
    LEFT JOIN categories c ON t.category_id = c.id
    ORDER BY t.created_at DESC
  `).all() as any[];

  res.json(tickets);
});

export default router;
