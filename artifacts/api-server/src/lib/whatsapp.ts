import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidGroup,
  downloadMediaMessage,
  type WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import path from "path";
import fs from "fs";
import qrcode from "qrcode";
import { db, nextTicketNumber, getInactivityMinutes, savePreTicketMessage } from "./database";
import { logger } from "./logger";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const SESSION_DIR = path.join(DATA_DIR, "whatsapp-session");
const MEDIA_DIR = path.join(DATA_DIR, "media");

// ─── Media download ───────────────────────────────────────────────────────────

function getMediaExt(msg: any): string | null {
  const m = msg.message ?? {};
  if (m.imageMessage) {
    const mime = (m.imageMessage.mimetype ?? "image/jpeg").split(";")[0].split("/")[1] ?? "jpeg";
    return mime === "png" ? ".png" : mime === "webp" ? ".webp" : ".jpg";
  }
  if (m.audioMessage || m.pttMessage) return ".ogg";
  if (m.videoMessage) return ".mp4";
  if (m.stickerMessage) return ".webp";
  if (m.documentMessage) return path.extname(m.documentMessage.fileName ?? "") || ".bin";
  if (m.documentWithCaptionMessage?.message?.documentMessage)
    return path.extname(m.documentWithCaptionMessage.message.documentMessage.fileName ?? "") || ".bin";
  return null;
}

async function downloadAndSaveMedia(sock: WASocket, msg: any): Promise<string | null> {
  const ext = getMediaExt(msg);
  if (!ext) return null;
  try {
    if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const buffer = await downloadMediaMessage(msg, "buffer", {}, {
      logger: logger.child({ module: "media" }) as any,
      reuploadRequest: sock.updateMediaMessage,
    }) as Buffer;
    const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`;
    fs.writeFileSync(path.join(MEDIA_DIR, filename), buffer);
    return `/api/media/${filename}`;
  } catch (err) {
    logger.warn({ err }, "Failed to download media — storing text only");
    return null;
  }
}

export type WAStatus = "connected" | "disconnected" | "connecting" | "qr_ready";

interface WAState {
  status: WAStatus;
  qrCode: string | null;
  phoneNumber: string | null;
  profileName: string | null;
  socket: WASocket | null;
}

const state: WAState = {
  status: "disconnected",
  qrCode: null,
  phoneNumber: null,
  profileName: null,
  socket: null,
};

let reconnectTimer: NodeJS.Timeout | null = null;

// ─── Deduplicação de mensagens ────────────────────────────────────────────────
const MAX_SEEN = 2000;
const seenMsgIds = new Set<string>();
function isSeenMsg(id: string): boolean {
  if (seenMsgIds.has(id)) return true;
  seenMsgIds.add(id);
  if (seenMsgIds.size > MAX_SEEN) {
    const first = seenMsgIds.values().next().value!;
    seenMsgIds.delete(first);
  }
  return false;
}

function clearReconnectTimer() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
}

export function getStatus() {
  return {
    connected: state.status === "connected",
    status: state.status,
    qrCode: state.qrCode,
    phoneNumber: state.phoneNumber,
    profileName: state.profileName,
  };
}

export async function startWhatsApp() {
  clearReconnectTimer();
  if (!fs.existsSync(SESSION_DIR)) fs.mkdirSync(SESSION_DIR, { recursive: true });

  state.status = "connecting";
  state.qrCode = null;

  try {
    const { version } = await fetchLatestBaileysVersion();
    const { state: authState, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    const sock = makeWASocket({
      version,
      auth: authState,
      printQRInTerminal: false,
      logger: logger.child({ module: "baileys" }) as any,
      browser: ["SuportyHub", "Chrome", "1.0.0"],
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    state.socket = sock;
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrCode = await qrcode.toDataURL(qr);
          state.status = "qr_ready";
          logger.info("QR code generated");
        } catch (err) { logger.error({ err }, "Failed to generate QR code"); }
      }

      if (connection === "close") {
        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        logger.info({ statusCode, shouldReconnect }, "Connection closed");
        state.status = "disconnected";
        state.socket = null;
        state.qrCode = null;
        state.phoneNumber = null;
        state.profileName = null;

        if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
          clearSessionFiles();
        }
        if (shouldReconnect) {
          reconnectTimer = setTimeout(() => startWhatsApp(), 5000);
        }
      }

      if (connection === "open") {
        state.status = "connected";
        state.qrCode = null;
        try {
          const jid = sock.user?.id;
          if (jid) state.phoneNumber = jid.split(":")[0].split("@")[0];
          state.profileName = sock.user?.name ?? null;
        } catch { /* ignore */ }
        logger.info({ phone: state.phoneNumber }, "WhatsApp connected");
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const msg of messages) {
        // ── Filtros de entrada (ordem importa: mais baratos primeiro) ──────────

        // 1. Sem conteúdo real
        if (!msg.message) continue;

        // 2. Próprias mensagens
        if (msg.key.fromMe) continue;

        // 3. Deduplicação
        if (msg.key.id && isSeenMsg(msg.key.id)) continue;

        // 4. Broadcasts e listas de transmissão
        if (msg.broadcast) continue;
        if (isJidBroadcast(msg.key.remoteJid ?? "")) continue;

        // 5. Grupos
        if (isJidGroup(msg.key.remoteJid ?? "")) continue;

        // 6. Mensagens de protocolo/sistema do WhatsApp
        if (msg.message.protocolMessage) continue;

        // 7. Reações
        if (msg.message.reactionMessage) continue;

        // 8. Mensagens geradas automaticamente pelo WA Business API
        if (msg.key.id?.startsWith("BAE")) continue;

        // ── Processamento normal ───────────────────────────────────────────────
        const jid = msg.key.remoteJid ?? "";
        const phone = jid.replace("@s.whatsapp.net", "").replace("@c.us", "");
        const pushName = msg.pushName ?? null;

        await handleIncomingMessage(sock, phone, pushName, msg);
      }
    });
  } catch (err) {
    logger.error({ err }, "Failed to start WhatsApp");
    state.status = "disconnected";
    reconnectTimer = setTimeout(() => startWhatsApp(), 10000);
  }
}

function clearSessionFiles() {
  try {
    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  } catch (err) { logger.error({ err }, "Failed to clear session files"); }
}

export async function reconnect() {
  clearReconnectTimer();
  if (state.socket) { try { await state.socket.logout(); } catch { /* ignore */ } state.socket = null; }
  clearSessionFiles();
  await startWhatsApp();
}

export async function disconnect() {
  clearReconnectTimer();
  if (state.socket) { try { await state.socket.logout(); } catch { /* ignore */ } state.socket = null; }
  clearSessionFiles();
  state.status = "disconnected";
  state.qrCode = null;
  state.phoneNumber = null;
  state.profileName = null;
}

export async function sendMessage(phone: string, text: string) {
  if (!state.socket || state.status !== "connected") {
    logger.warn("Cannot send message — WhatsApp not connected");
    return false;
  }
  try {
    const jid = phone.includes("@") ? phone : `${phone}@s.whatsapp.net`;
    await state.socket.sendMessage(jid, { text });
    return true;
  } catch (err) {
    logger.error({ err, phone }, "Failed to send WhatsApp message");
    return false;
  }
}

// ─── Conversation state per phone ────────────────────────────────────────────

type ConvStep =
  | "idle"        // nunca falou antes
  | "menu"        // menu enviado, aguarda 1 ou 2
  | "ask_name"    // aguarda nome do cliente (se não identificado)
  | "branch"      // aguarda número da filial
  | "department"  // aguarda número do departamento
  | "category"    // aguarda número da categoria
  | "description" // aguarda descrição do problema
  | "active"      // chamado aberto, conversando
  | "supplier"    // modo fornecedor
  | "closed";     // chamado encerrado — aguarda próxima msg para mostrar menu

type ConvMode = "bot" | "human" | "supplier";

interface ConvState {
  step: ConvStep;
  mode: ConvMode;
  pushName: string | null;
  clientName: string | null;    // nome confirmado (digitado ou identificado)
  ticketId: number | null;
  branchId: number | null;
  departmentId: number | null;
  categoryId: number | null;
}

const convStates = new Map<string, ConvState>();

// ─── Inatividade PRÉ-ticket: 2min aviso + 3min encerrar ──────────────────────
interface InactivityState {
  warnTimer: NodeJS.Timeout | null;
  closeTimer: NodeJS.Timeout | null;
}
const inactivityTimers = new Map<string, InactivityState>();

function getConvState(phone: string): ConvState {
  if (!convStates.has(phone)) {
    convStates.set(phone, { step: "idle", mode: "bot", pushName: null, clientName: null, ticketId: null, branchId: null, departmentId: null, categoryId: null });
  }
  return convStates.get(phone)!;
}

function resetConv(phone: string, toStep: ConvStep = "idle") {
  const conv = getConvState(phone);
  conv.step = toStep;
  conv.mode = "bot";
  conv.ticketId = null;
  conv.branchId = null;
  conv.departmentId = null;
  conv.categoryId = null;
  // clientName is kept across sessions so the user doesn't need to re-enter it
}

export function setConvMode(phone: string, mode: ConvMode) {
  const conv = getConvState(phone);
  conv.mode = mode;
  if (mode === "bot") conv.step = "idle";
  logger.info({ phone, mode }, "Conv mode changed");
}

export function getConvMode(phone: string): ConvMode {
  return getConvState(phone).mode;
}

// ─── Inatividade — 2min aviso + 3min encerrar (APENAS pré-ticket) ─────────────

function startPreTicketInactivity(phone: string) {
  clearInactivityTimer(phone);

  const WARN_MS = 2 * 60 * 1000;   // 2 minutos para aviso
  const CLOSE_MS = 3 * 60 * 1000;  // mais 3 minutos para encerrar

  const timers: InactivityState = { warnTimer: null, closeTimer: null };

  timers.warnTimer = setTimeout(async () => {
    timers.warnTimer = null;
    const conv = getConvState(phone);
    if (conv.ticketId) { clearInactivityTimer(phone); return; }

    const warnMsg = getAutoMessage("inactivity_warning");
    if (warnMsg) await sendMessage(phone, warnMsg);
    savePreTicketMessage(phone, "outbound", "text", warnMsg || "Aviso de inatividade", "Sistema");

    timers.closeTimer = setTimeout(async () => {
      timers.closeTimer = null;
      inactivityTimers.delete(phone);
      const convAfter = getConvState(phone);
      if (convAfter.ticketId) return;

      const closeMsg = getAutoMessage("inactivity_closed");
      if (closeMsg) await sendMessage(phone, closeMsg);
      savePreTicketMessage(phone, "outbound", "text", closeMsg || "Encerrado por inatividade", "Sistema");

      resetConv(phone, "closed");
      logger.info({ phone }, "Pre-ticket inactivity timeout — session closed");
    }, CLOSE_MS);

  }, WARN_MS);

  inactivityTimers.set(phone, timers);
}

function clearInactivityTimer(phone: string) {
  const timers = inactivityTimers.get(phone);
  if (timers) {
    if (timers.warnTimer) clearTimeout(timers.warnTimer);
    if (timers.closeTimer) clearTimeout(timers.closeTimer);
    inactivityTimers.delete(phone);
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getAutoMessage(trigger: string): string {
  const row = db.prepare("SELECT content FROM auto_messages WHERE trigger = ? AND active = 1").get(trigger) as { content: string } | undefined;
  return row?.content ?? "";
}

function buildNumberedList(items: Array<{ id: number; name: string }>): string {
  return items.map((item, i) => `*${i + 1}.* ${item.name}`).join("\n");
}

function formatListMessage(template: string, items: Array<{ id: number; name: string }>): string {
  const list = buildNumberedList(items);
  return template.replace("{branches}", list).replace("{departments}", list).replace("{categories}", list);
}

async function sendWelcomeMenu(phone: string, nome?: string | null) {
  let msg = getAutoMessage("welcome");
  if (!msg) return;
  msg = msg.replace("{nome}", nome || "");
  await sendMessage(phone, msg);
  savePreTicketMessage(phone, "outbound", "text", msg, "Bot");
}

function detectMessage(msg: any): { type: string; content: string; text: string } {
  const m = msg.message ?? {};

  if (m.conversation) return { type: "text", content: m.conversation, text: m.conversation };
  if (m.extendedTextMessage?.text) return { type: "text", content: m.extendedTextMessage.text, text: m.extendedTextMessage.text };
  if (m.audioMessage) return { type: "audio", content: "🎵 Mensagem de áudio", text: "" };
  if (m.pttMessage) return { type: "audio", content: "🎤 Mensagem de voz", text: "" };
  if (m.imageMessage) return { type: "image", content: `🖼️ Imagem${m.imageMessage.caption ? ": " + m.imageMessage.caption : ""}`, text: m.imageMessage.caption ?? "" };
  if (m.videoMessage) return { type: "video", content: `🎥 Vídeo${m.videoMessage.caption ? ": " + m.videoMessage.caption : ""}`, text: m.videoMessage.caption ?? "" };
  if (m.documentMessage) return { type: "document", content: `📄 Documento: ${m.documentMessage.fileName ?? m.documentMessage.title ?? "arquivo"}`, text: "" };
  if (m.documentWithCaptionMessage) {
    const doc = m.documentWithCaptionMessage.message?.documentMessage;
    return { type: "document", content: `📄 Documento: ${doc?.fileName ?? "arquivo"}`, text: "" };
  }
  if (m.locationMessage) return { type: "text", content: `📍 Localização: lat ${m.locationMessage.degreesLatitude?.toFixed(5)}, lng ${m.locationMessage.degreesLongitude?.toFixed(5)}`, text: "" };
  if (m.liveLocationMessage) return { type: "text", content: "📍 Localização ao vivo", text: "" };
  if (m.contactMessage) return { type: "text", content: `👤 Contato: ${m.contactMessage.displayName ?? ""}`, text: "" };
  if (m.contactsArrayMessage) return { type: "text", content: `👥 Contatos (${m.contactsArrayMessage.contacts?.length ?? 0})`, text: "" };
  if (m.stickerMessage) return { type: "image", content: "🎭 Sticker", text: "" };
  if (m.reactionMessage) return { type: "text", content: "", text: "" };

  const keys = Object.keys(m).filter(k => !["messageContextInfo", "deviceSentMessage"].includes(k));
  return { type: "text", content: `📎 Mídia: ${keys[0] ?? "desconhecida"}`, text: "" };
}

// ─── Helper: save inbound message + download media ───────────────────────────

async function saveInboundMsg(sock: WASocket, ticketId: number, msgType: string, msgContent: string, senderName: string, msg: any): Promise<void> {
  const mediaUrl = await downloadAndSaveMedia(sock, msg);
  db.prepare(
    "INSERT INTO messages (ticket_id, direction, type, content, sender_name, media_url) VALUES (?, 'inbound', ?, ?, ?, ?)"
  ).run(ticketId, msgType, msgContent, senderName, mediaUrl);
}

// ─── Saudação dinâmica por horário ────────────────────────────────────────────

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

// ─── Bot/automation message filter — MELHORADO ───────────────────────────────
// Detecta mensagens de: ChatGPT, Gemini, Claude, Copilot, bots internos, webhooks

const BOT_PATTERNS = [
  // Automação genérica
  /mensagem\s+autom[aá]tica/i,
  /resposta\s+autom[aá]tica/i,
  /auto[- ]?reply/i,
  /chatbot/i,
  /atendimento\s+eletr[oô]nico/i,
  /mensagem\s+gerada\s+automaticamente/i,
  /sistema\s+autom[aá]tico/i,
  /automa[çc][aã]o\s+de\s+mensagens?/i,
  /\bbot\s+responde/i,
  /resposta\s+de\s+bot/i,
  // Assistentes de IA específicos
  /\bchatgpt\b/i,
  /\bgemini\b/i,
  /\bclaude\b/i,
  /\bcopilot\b/i,
  /\bgpt[-\s]?[34]/i,
  /\bopenai\b/i,
  /sou\s+um\s+assistente\s+(de\s+ia|artificial|virtual)/i,
  /sou\s+uma\s+ia\b/i,
  /como\s+(assistente|modelo)\s+de\s+linguagem/i,
  /large\s+language\s+model/i,
  /\bllm\b/i,
  // Webhooks e integrações automáticas
  /webhook\s+autom[aá]tico/i,
  /notifica[çc][aã]o\s+autom[aá]tica/i,
  /este\s+[eé]\s+um\s+aviso\s+autom[aá]tico/i,
];

function isBotMessage(content: string): boolean {
  if (!content) return false;
  return BOT_PATTERNS.some(p => p.test(content));
}

// ─── Message handler ─────────────────────────────────────────────────────────

async function handleIncomingMessage(sock: WASocket, phone: string, pushName: string | null, msg: any) {
  const conv = getConvState(phone);
  if (pushName) conv.pushName = pushName;
  const nome = conv.clientName ?? conv.pushName ?? pushName ?? "";

  const { type: msgType, content: msgContent, text } = detectMessage(msg);
  const trimmed = text.trim();

  if (msg.message?.reactionMessage) return;

  // ── BOT FILTER — ignora mensagens de bots/automações (inclui IA) ──────────
  if (isBotMessage(msgContent) || isBotMessage(text)) {
    logger.info({ phone }, "Bot/automation message detected — ignoring");
    return;
  }

  // ── MODE: HUMAN — só armazena ─────────────────────────────────────────────
  if (conv.mode === "human") {
    if (conv.ticketId) {
      await saveInboundMsg(sock, conv.ticketId, msgType, msgContent, nome, msg);
      db.prepare("UPDATE tickets SET last_message_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(conv.ticketId);
    }
    return;
  }

  // ── MODE/STEP: SUPPLIER ───────────────────────────────────────────────────
  if (conv.mode === "supplier" || conv.step === "supplier") {
    let ticketId = conv.ticketId;
    if (!ticketId) {
      const existing = db.prepare("SELECT id FROM tickets WHERE whatsapp_phone = ? AND status IN ('open','in_progress') ORDER BY created_at DESC LIMIT 1").get(phone) as { id: number } | undefined;
      if (existing) {
        ticketId = existing.id;
      } else {
        const ticketNumber = nextTicketNumber();
        const result = db.prepare(`INSERT INTO tickets (ticket_number, whatsapp_phone, client_name, description, status, last_message_at) VALUES (?, ?, ?, 'Atendimento Fornecedor', 'open', datetime('now'))`).run(ticketNumber, phone, nome || pushName);
        ticketId = result.lastInsertRowid as number;
        db.prepare("INSERT INTO activity_log (ticket_id, action, detail) VALUES (?, 'ticket_opened', 'Chamado de fornecedor aberto')").run(ticketId);
      }
      conv.ticketId = ticketId;
    }
    await saveInboundMsg(sock, ticketId, msgType, msgContent, nome, msg);
    db.prepare("UPDATE tickets SET last_message_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(ticketId);
    return;
  }

  // ── STEP: IDLE — primeira mensagem ───────────────────────────────────────
  if (conv.step === "idle") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    conv.step = "menu";
    await sendWelcomeMenu(phone, nome);
    startPreTicketInactivity(phone);
    return;
  }

  // ── STEP: CLOSED — reabre automaticamente após encerramento ──────────────
  if (conv.step === "closed") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    conv.step = "menu";
    await sendWelcomeMenu(phone, nome);
    startPreTicketInactivity(phone);
    return;
  }

  // ── STEP: MENU ─────────────────────────────────────────────────────────────
  if (conv.step === "menu") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    if (trimmed === "1") {
      conv.branchId = null; conv.departmentId = null; conv.categoryId = null; conv.ticketId = null;

      // Verificar se nome já identificado
      const hasName = !!(conv.clientName || conv.pushName);
      if (!hasName) {
        conv.step = "ask_name";
        const askNameMsg = getAutoMessage("ask_name") || "Olá! Não consegui identificar seu nome. Por favor, informe seu nome completo para prosseguirmos.";
        await sendMessage(phone, askNameMsg);
        savePreTicketMessage(phone, "outbound", "text", askNameMsg, "Bot");
        startPreTicketInactivity(phone);
      } else {
        conv.step = "branch";
        const branches = db.prepare("SELECT id, name FROM branches WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
        const branchMsg = formatListMessage(getAutoMessage("ask_branch"), branches);
        await sendMessage(phone, branchMsg);
        savePreTicketMessage(phone, "outbound", "text", branchMsg, "Bot");
        startPreTicketInactivity(phone);
      }
    } else if (trimmed === "2") {
      clearInactivityTimer(phone);
      conv.step = "supplier";
      conv.mode = "supplier";
      conv.ticketId = null;
      const welcomeMsg = getAutoMessage("supplier_welcome");
      if (welcomeMsg) await sendMessage(phone, welcomeMsg);
    } else {
      const invalidMsg = getAutoMessage("invalid_menu");
      if (invalidMsg) await sendMessage(phone, invalidMsg);
      savePreTicketMessage(phone, "outbound", "text", invalidMsg || "Opção inválida", "Bot");
      startPreTicketInactivity(phone);
    }
    return;
  }

  // ── STEP: ASK_NAME — solicitar nome do cliente ────────────────────────────
  if (conv.step === "ask_name") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, "Cliente");
    const nameInput = text.trim();
    if (!nameInput || nameInput.length < 2) {
      const retry = "Por favor, informe um nome válido para prosseguir.";
      await sendMessage(phone, retry);
      savePreTicketMessage(phone, "outbound", "text", retry, "Bot");
      startPreTicketInactivity(phone);
      return;
    }

    conv.clientName = nameInput;
    conv.step = "branch";
    const branches = db.prepare("SELECT id, name FROM branches WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
    const branchMsg = formatListMessage(getAutoMessage("ask_branch"), branches);
    await sendMessage(phone, branchMsg);
    savePreTicketMessage(phone, "outbound", "text", branchMsg, "Bot");
    startPreTicketInactivity(phone);
    return;
  }

  // ── STEP: BRANCH ───────────────────────────────────────────────────────────
  if (conv.step === "branch") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    const branches = db.prepare("SELECT id, name FROM branches WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
    const idx = parseInt(trimmed) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < branches.length) {
      conv.branchId = branches[idx].id;
      conv.step = "department";
      const departments = db.prepare("SELECT id, name FROM departments WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
      const deptMsg = formatListMessage(getAutoMessage("ask_department"), departments);
      await sendMessage(phone, deptMsg);
      savePreTicketMessage(phone, "outbound", "text", deptMsg, "Bot");
      startPreTicketInactivity(phone);
    } else {
      const errMsg = `${getAutoMessage("invalid_option")}\n\n${formatListMessage(getAutoMessage("ask_branch"), branches)}`;
      await sendMessage(phone, errMsg);
      savePreTicketMessage(phone, "outbound", "text", errMsg, "Bot");
      startPreTicketInactivity(phone);
    }
    return;
  }

  // ── STEP: DEPARTMENT ───────────────────────────────────────────────────────
  if (conv.step === "department") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    const departments = db.prepare("SELECT id, name FROM departments WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
    const idx = parseInt(trimmed) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < departments.length) {
      conv.departmentId = departments[idx].id;
      conv.step = "category";
      const categories = db.prepare("SELECT id, name FROM categories WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
      const catMsg = formatListMessage(getAutoMessage("ask_category"), categories);
      await sendMessage(phone, catMsg);
      savePreTicketMessage(phone, "outbound", "text", catMsg, "Bot");
      startPreTicketInactivity(phone);
    } else {
      const errMsg = `${getAutoMessage("invalid_option")}\n\n${formatListMessage(getAutoMessage("ask_department"), departments)}`;
      await sendMessage(phone, errMsg);
      savePreTicketMessage(phone, "outbound", "text", errMsg, "Bot");
      startPreTicketInactivity(phone);
    }
    return;
  }

  // ── STEP: CATEGORY ─────────────────────────────────────────────────────────
  if (conv.step === "category") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    const categories = db.prepare("SELECT id, name FROM categories WHERE active = 1 ORDER BY id").all() as Array<{ id: number; name: string }>;
    const idx = parseInt(trimmed) - 1;
    if (!isNaN(idx) && idx >= 0 && idx < categories.length) {
      conv.categoryId = categories[idx].id;
      conv.step = "description";
      const descMsg = getAutoMessage("ask_description");
      await sendMessage(phone, descMsg);
      savePreTicketMessage(phone, "outbound", "text", descMsg, "Bot");
      startPreTicketInactivity(phone);
    } else {
      const errMsg = `${getAutoMessage("invalid_option")}\n\n${formatListMessage(getAutoMessage("ask_category"), categories)}`;
      await sendMessage(phone, errMsg);
      savePreTicketMessage(phone, "outbound", "text", errMsg, "Bot");
      startPreTicketInactivity(phone);
    }
    return;
  }

  // ── STEP: DESCRIPTION → criar chamado ─────────────────────────────────────
  if (conv.step === "description") {
    savePreTicketMessage(phone, "inbound", msgType, msgContent, nome || "Cliente");
    const descContent = msgContent.trim() || text.trim();
    if (!descContent) {
      const retry = "Por favor, descreva o problema para prosseguir.";
      await sendMessage(phone, retry);
      savePreTicketMessage(phone, "outbound", "text", retry, "Bot");
      startPreTicketInactivity(phone);
      return;
    }

    // Ticket criado — cancela inatividade pré-ticket definitivamente
    clearInactivityTimer(phone);

    const clientName = conv.clientName || conv.pushName || pushName || nome;
    const ticketNumber = nextTicketNumber();
    const result = db.prepare(
      `INSERT INTO tickets (ticket_number, whatsapp_phone, client_name, branch_id, department_id, category_id, description, status, last_message_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', datetime('now'))`
    ).run(ticketNumber, phone, clientName, conv.branchId, conv.departmentId, conv.categoryId, descContent);

    const ticketId = result.lastInsertRowid as number;
    conv.ticketId = ticketId;
    conv.step = "active";

    // Importar mensagens pré-ticket para o histórico do chamado
    const preMsgs = db.prepare(
      "SELECT * FROM pre_ticket_messages WHERE phone = ? ORDER BY created_at ASC"
    ).all(phone) as any[];

    for (const pm of preMsgs) {
      db.prepare(
        "INSERT INTO messages (ticket_id, direction, type, content, sender_name, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(ticketId, pm.direction, pm.type, pm.content, pm.sender_name ?? null, pm.created_at);
    }

    // Limpar pré-ticket messages deste telefone após importação
    db.prepare("DELETE FROM pre_ticket_messages WHERE phone = ?").run(phone);

    await saveInboundMsg(sock, ticketId, msgType, msgContent, clientName ?? "", msg);
    db.prepare("INSERT INTO activity_log (ticket_id, action, detail) VALUES (?, 'ticket_opened', 'Chamado aberto pelo cliente via WhatsApp')").run(ticketId);

    const confirmMsg = getAutoMessage("ticket_opened").replace("{ticketNumber}", ticketNumber);
    await sendMessage(phone, confirmMsg);
    db.prepare("INSERT INTO messages (ticket_id, direction, type, content, sender_name) VALUES (?, 'outbound', 'text', ?, 'Bot')").run(ticketId, confirmMsg);
    return;
  }

  // ── STEP: ACTIVE — chamado aberto, armazena mensagens. SEM inatividade ─────
  if (conv.step === "active" && conv.ticketId) {
    // Se o chamado estava "resolvido" ou "closed" e o cliente respondeu, reabrir automaticamente
    const currentTicket = db.prepare("SELECT status FROM tickets WHERE id = ?").get(conv.ticketId) as { status: string } | undefined;
    if (currentTicket?.status === "resolved" || currentTicket?.status === "closed") {
      db.prepare("UPDATE tickets SET status = 'open', updated_at = datetime('now') WHERE id = ?").run(conv.ticketId);
      db.prepare("INSERT INTO activity_log (ticket_id, action, detail) VALUES (?, 'status_changed', ?)").run(
        conv.ticketId, "Chamado reaberto automaticamente — cliente enviou nova mensagem"
      );
    }
    await saveInboundMsg(sock, conv.ticketId, msgType, msgContent, nome, msg);
    db.prepare("UPDATE tickets SET last_message_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(conv.ticketId);
    return;
  }

  // Fallback
  conv.step = "menu";
  await sendWelcomeMenu(phone, nome);
  startPreTicketInactivity(phone);
}

// ─── Notificações de status ───────────────────────────────────────────────────

export async function notifyStatusChange(
  ticketId: number,
  newStatus: string,
  previousStatus: string = "",
  attendantName: string = ""
) {
  const ticket = db.prepare("SELECT * FROM tickets WHERE id = ?").get(ticketId) as any;
  if (!ticket) return;

  // ── TRANSIÇÃO PARA EM ATENDIMENTO: apresentação do atendente ───────────────
  if (newStatus === "in_progress" && previousStatus !== "in_progress") {
    const nome = attendantName || "Atendente";
    const msg =
      `Olá, ${getGreeting()}!\n\n` +
      `Sou ${nome}, analista responsável pelo seu chamado.\n\n` +
      `A partir deste momento acompanharei seu atendimento e darei continuidade à tratativa da sua solicitação.\n\n\n` +
      `Atenciosamente,\n${nome}`;
    await sendMessage(ticket.whatsapp_phone, msg);
    return;
  }

  // ── STATUS RESOLVIDO: notifica o cliente ──────────────────────────────────
  if (newStatus === "resolved") {
    const template = getAutoMessage("status_resolved");
    if (template) {
      const message = template.replace("{ticketNumber}", ticket.ticket_number);
      await sendMessage(ticket.whatsapp_phone, message);
    }
    return;
  }

  // ── FECHAR CHAMADO: mensagem de encerramento + reset da conversa ───────────
  if (newStatus === "closed") {
    clearInactivityTimer(ticket.whatsapp_phone);

    const conv = getConvState(ticket.whatsapp_phone);
    if (conv.mode !== "human") {
      const template = getAutoMessage("status_resolved");
      if (template) {
        const message = template.replace("{ticketNumber}", ticket.ticket_number);
        await sendMessage(ticket.whatsapp_phone, message);
      }
      resetConv(ticket.whatsapp_phone, "closed");
    }
    return;
  }
}
