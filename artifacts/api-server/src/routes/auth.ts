import { Router } from "express";
import { loginUser, parseAuthHeader, deleteSession } from "../lib/auth";

const router = Router();

router.post("/auth/login", (req, res): void => {
  const { name, password } = req.body;
  if (!name || !password) {
    res.status(400).json({ error: "Nome e senha são obrigatórios" }); return;
  }

  const result = loginUser(name, password);
  if (!result) {
    res.status(401).json({ error: "Nome ou senha inválidos" }); return;
  }

  res.json({ token: result.token, user: result.user });
});

router.post("/auth/logout", (req, res) => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    deleteSession(auth.slice(7));
  }
  res.json({ success: true });
});

router.get("/auth/me", (req, res): void => {
  const user = parseAuthHeader(req.headers.authorization);
  if (!user) { res.status(401).json({ error: "Não autenticado" }); return; }
  res.json(user);
});

export default router;
