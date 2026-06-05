import { Router } from "express";
import { db } from "../lib/database";

const router = Router();

// ─── Branches ──────────────────────────────────────────────────────────────────
router.get("/settings/branches", (_req, res) => {
  const rows = db.prepare("SELECT * FROM branches ORDER BY name ASC").all() as any[];
  res.json(rows.map(r => ({ id: r.id, name: r.name, active: r.active === 1 })));
});

router.post("/settings/branches", (req, res): void => {
  const { name, active = true } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const result = db.prepare("INSERT INTO branches (name, active) VALUES (?, ?)").run(name.trim(), active ? 1 : 0);
  const row = db.prepare("SELECT * FROM branches WHERE id = ?").get(result.lastInsertRowid) as any;
  res.status(201).json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.put("/settings/branches/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const { name, active } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  db.prepare("UPDATE branches SET name = ?, active = ? WHERE id = ?").run(name.trim(), active ? 1 : 0, id);
  const row = db.prepare("SELECT * FROM branches WHERE id = ?").get(id) as any;
  if (!row) { res.status(404).json({ error: "Filial não encontrada" }); return; }
  res.json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.delete("/settings/branches/:id", (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare("DELETE FROM branches WHERE id = ?").run(id);
  res.json({ success: true, message: "Filial removida" });
});

// ─── Departments ───────────────────────────────────────────────────────────────
router.get("/settings/departments", (_req, res) => {
  const rows = db.prepare("SELECT * FROM departments ORDER BY name ASC").all() as any[];
  res.json(rows.map(r => ({ id: r.id, name: r.name, active: r.active === 1 })));
});

router.post("/settings/departments", (req, res): void => {
  const { name, active = true } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const result = db.prepare("INSERT INTO departments (name, active) VALUES (?, ?)").run(name.trim(), active ? 1 : 0);
  const row = db.prepare("SELECT * FROM departments WHERE id = ?").get(result.lastInsertRowid) as any;
  res.status(201).json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.put("/settings/departments/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const { name, active } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  db.prepare("UPDATE departments SET name = ?, active = ? WHERE id = ?").run(name.trim(), active ? 1 : 0, id);
  const row = db.prepare("SELECT * FROM departments WHERE id = ?").get(id) as any;
  if (!row) { res.status(404).json({ error: "Departamento não encontrado" }); return; }
  res.json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.delete("/settings/departments/:id", (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare("DELETE FROM departments WHERE id = ?").run(id);
  res.json({ success: true, message: "Departamento removido" });
});

// ─── Categories ────────────────────────────────────────────────────────────────
router.get("/settings/categories", (_req, res) => {
  const rows = db.prepare("SELECT * FROM categories ORDER BY name ASC").all() as any[];
  res.json(rows.map(r => ({ id: r.id, name: r.name, active: r.active === 1 })));
});

router.post("/settings/categories", (req, res): void => {
  const { name, active = true } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  const result = db.prepare("INSERT INTO categories (name, active) VALUES (?, ?)").run(name.trim(), active ? 1 : 0);
  const row = db.prepare("SELECT * FROM categories WHERE id = ?").get(result.lastInsertRowid) as any;
  res.status(201).json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.put("/settings/categories/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const { name, active } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Nome é obrigatório" }); return; }
  db.prepare("UPDATE categories SET name = ?, active = ? WHERE id = ?").run(name.trim(), active ? 1 : 0, id);
  const row = db.prepare("SELECT * FROM categories WHERE id = ?").get(id) as any;
  if (!row) { res.status(404).json({ error: "Categoria não encontrada" }); return; }
  res.json({ id: row.id, name: row.name, active: row.active === 1 });
});

router.delete("/settings/categories/:id", (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  res.json({ success: true, message: "Categoria removida" });
});

// ─── Auto Messages ─────────────────────────────────────────────────────────────
router.get("/settings/messages", (_req, res) => {
  const rows = db.prepare("SELECT * FROM auto_messages ORDER BY id ASC").all() as any[];
  res.json(rows.map(r => ({ id: r.id, trigger: r.trigger, content: r.content, active: r.active === 1 })));
});

router.post("/settings/messages", (req, res): void => {
  const { trigger, content, active = true } = req.body;
  if (!trigger || !content?.trim()) { res.status(400).json({ error: "Trigger e conteúdo são obrigatórios" }); return; }
  const result = db.prepare("INSERT INTO auto_messages (trigger, content, active) VALUES (?, ?, ?)").run(trigger, content.trim(), active ? 1 : 0);
  const row = db.prepare("SELECT * FROM auto_messages WHERE id = ?").get(result.lastInsertRowid) as any;
  res.status(201).json({ id: row.id, trigger: row.trigger, content: row.content, active: row.active === 1 });
});

router.put("/settings/messages/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const { trigger, content, active } = req.body;
  if (!trigger || !content?.trim()) { res.status(400).json({ error: "Trigger e conteúdo são obrigatórios" }); return; }
  db.prepare("UPDATE auto_messages SET trigger = ?, content = ?, active = ? WHERE id = ?").run(trigger, content.trim(), active ? 1 : 0, id);
  const row = db.prepare("SELECT * FROM auto_messages WHERE id = ?").get(id) as any;
  if (!row) { res.status(404).json({ error: "Mensagem não encontrada" }); return; }
  res.json({ id: row.id, trigger: row.trigger, content: row.content, active: row.active === 1 });
});

router.delete("/settings/messages/:id", (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare("DELETE FROM auto_messages WHERE id = ?").run(id);
  res.json({ success: true, message: "Mensagem removida" });
});

export default router;
