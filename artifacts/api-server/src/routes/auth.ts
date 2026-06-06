import { Router } from "express";
import { loginUser, parseAuthHeader, deleteSession } from "../lib/auth";
import { addAuditLog } from "../lib/database";

const router = Router();

router.post("/auth/login", (req, res): void => {
  const { name, password } = req.body;
  const ip = req.ip ?? req.socket.remoteAddress ?? null;

  if (!name || !password) {
    res.status(400).json({ error: "Nome e senha são obrigatórios" }); return;
  }

  const result = loginUser(name, password);
  if (!result) {
    addAuditLog({ action: "login_failed", detail: `Tentativa de login com nome: ${name}`, ip });
    res.status(401).json({ error: "Nome ou senha inválidos" }); return;
  }

  addAuditLog({ userId: result.user.userId, userName: result.user.name, action: "login", entity: "user", entityId: result.user.userId, detail: "Login bem-sucedido", ip });
  res.json({ token: result.token, user: result.user });
});

router.post("/auth/logout", (req, res) => {
  const auth = req.headers.authorization;
  const user = parseAuthHeader(auth);
  if (auth?.startsWith("Bearer ")) {
    deleteSession(auth.slice(7));
  }
  if (user) {
    const ip = req.ip ?? req.socket.remoteAddress ?? null;
    addAuditLog({ userId: user.userId, userName: user.name, action: "logout", entity: "user", entityId: user.userId, detail: "Logout", ip });
  }
  res.json({ success: true });
});

router.get("/auth/me", (req, res): void => {
  const user = parseAuthHeader(req.headers.authorization);
  if (!user) { res.status(401).json({ error: "Não autenticado" }); return; }
  res.json(user);
});

export default router;
