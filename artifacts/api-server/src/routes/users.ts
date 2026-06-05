import { Router } from "express";
import { db } from "../lib/database";
import { hashPassword } from "../lib/crypto";

const router = Router();

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  manager: "Gestor",
  supervisor: "Supervisor",
  technician: "Técnico",
  attendant: "Atendente",
};

function mapUser(u: any) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    roleLabel: ROLE_LABELS[u.role] ?? u.role,
    active: u.active === 1,
    createdAt: u.created_at,
  };
}

router.get("/users", (_req, res) => {
  const users = db.prepare("SELECT * FROM users ORDER BY name ASC").all() as any[];
  res.json(users.map(mapUser));
});

router.post("/users", (req, res): void => {
  const { name, role, password } = req.body;

  if (!name?.trim() || !password?.trim()) {
    res.status(400).json({ error: "Nome e senha são obrigatórios" }); return;
  }

  const validRoles = ["admin", "manager", "supervisor", "technician", "attendant"];
  const userRole = validRoles.includes(role) ? role : "attendant";

  const exists = db.prepare("SELECT id FROM users WHERE name = ?").get(name.trim()) as any;
  if (exists) {
    res.status(409).json({ error: "Já existe um usuário com esse nome" }); return;
  }

  const hash = hashPassword(password);
  const result = db.prepare(
    "INSERT INTO users (name, role, password_hash) VALUES (?, ?, ?)"
  ).run(name.trim(), userRole, hash);

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid) as any;
  res.status(201).json(mapUser(user));
});

router.put("/users/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const { name, role, password, active } = req.body;

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
  if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }

  if (name?.trim()) {
    const exists = db.prepare("SELECT id FROM users WHERE name = ? AND id != ?").get(name.trim(), id) as any;
    if (exists) { res.status(409).json({ error: "Já existe um usuário com esse nome" }); return; }
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name.trim(), id);
    // Update assignee_name in tickets if name changed
    db.prepare("UPDATE tickets SET assignee_name = ? WHERE assigned_to = ?").run(name.trim(), id);
  }

  if (role) {
    const validRoles = ["admin", "manager", "supervisor", "technician", "attendant"];
    if (validRoles.includes(role)) {
      db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, id);
    }
  }

  if (password?.trim()) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), id);
  }

  if (active !== undefined) {
    db.prepare("UPDATE users SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  }

  const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
  res.json(mapUser(updated));
});

router.delete("/users/:id", (req, res): void => {
  const id = parseInt(req.params.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
  if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }

  // Soft delete
  db.prepare("UPDATE users SET active = 0 WHERE id = ?").run(id);
  res.json({ success: true });
});

export default router;
