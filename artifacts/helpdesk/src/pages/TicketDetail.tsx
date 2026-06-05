import { useGetTicket, useUpdateTicketStatus, useReplyToTicket, useAddTicketNote, getGetTicketQueryKey, TicketStatusUpdateStatus } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { StatusBadge } from "@/components/StatusBadge";
import { ArrowLeft, Send, StickyNote, FileText, Image as ImageIcon, Music, Video, Bot, UserCheck, Store, UserCircle, Loader2, BookText, Search, X, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { API, type User, type CannedResponse } from "@/lib/api";

const mediaTypeLabels: Record<string, string> = {
  audio: "Áudio", image: "Imagem", video: "Vídeo", document: "Documento",
};

const botModeLabel: Record<string, { label: string; color: string }> = {
  bot: { label: "Bot Ativo", color: "bg-blue-500" },
  human: { label: "Atendimento Humano", color: "bg-amber-500" },
  supplier: { label: "Fornecedor", color: "bg-purple-500" },
};

// ─── Canned Responses Picker ──────────────────────────────────────────────────

function CannedResponsePicker({
  onSelect,
  clientName,
  attendantName,
  ticketNumber,
}: {
  onSelect: (text: string) => void;
  clientName?: string | null;
  attendantName?: string | null;
  ticketNumber?: string;
}) {
  const [open, setOpen] = useState(false);
  const [responses, setResponses] = useState<CannedResponse[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState("all");
  const [categories, setCategories] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    Promise.all([API.listCannedResponses(), API.listCannedCategories()])
      .then(([res, cats]) => { setResponses(res.filter(r => r.active)); setCategories(cats); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const applyVariables = (content: string) => {
    const now = new Date();
    return content
      .replace(/\{nome_cliente\}/g, clientName || "Cliente")
      .replace(/\{nome_atendente\}/g, attendantName || "Atendente")
      .replace(/\{numero_chamado\}/g, ticketNumber || "")
      .replace(/\{data\}/g, format(now, "dd/MM/yyyy", { locale: ptBR }))
      .replace(/\{hora\}/g, format(now, "HH:mm", { locale: ptBR }))
      .replace(/\{departamento\}/g, "");
  };

  const filtered = responses.filter(r => {
    const matchCat = category === "all" || r.category === category;
    const q = search.toLowerCase();
    const matchSearch = !q || r.title.toLowerCase().includes(q) || r.content.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const grouped = filtered.reduce<Record<string, CannedResponse[]>>((acc, r) => {
    if (!acc[r.category]) acc[r.category] = [];
    acc[r.category].push(r);
    return acc;
  }, {});

  return (
    <div className="relative" ref={containerRef}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={open ? "secondary" : "ghost"}
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setOpen(v => !v)}
          >
            <BookText className="h-4 w-4 text-primary" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Respostas Prontas</TooltipContent>
      </Tooltip>

      {open && (
        <div className="absolute bottom-full left-0 mb-2 w-96 max-h-[420px] flex flex-col border rounded-lg shadow-xl bg-popover z-50 overflow-hidden">
          <div className="flex items-center justify-between px-3 pt-3 pb-2 border-b shrink-0">
            <span className="text-sm font-semibold">Respostas Prontas</span>
            <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => setOpen(false)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex gap-2 px-3 py-2 border-b shrink-0">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                autoFocus
                placeholder="Pesquisar..."
                className="h-7 pl-7 text-sm"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            {categories.length > 0 && (
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-7 w-32 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {categories.map(c => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <ScrollArea className="flex-1">
            {loading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-6 text-sm text-muted-foreground">Nenhuma resposta encontrada.</div>
            ) : (
              <div className="p-2 space-y-2">
                {Object.entries(grouped).map(([cat, items]) => (
                  <div key={cat}>
                    <div className="text-[10px] font-semibold uppercase text-muted-foreground px-2 py-1">{cat}</div>
                    {items.map(r => (
                      <button
                        key={r.id}
                        type="button"
                        className="w-full text-left px-3 py-2 rounded-md hover:bg-accent transition-colors group"
                        onClick={() => {
                          onSelect(applyVariables(r.content));
                          setOpen(false);
                          setSearch("");
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{r.title}</span>
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{r.content}</p>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TicketDetail() {
  const { id } = useParams();
  const ticketId = Number(id);
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);

  const [replyText, setReplyText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [cmdFeedback, setCmdFeedback] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [assigning, setAssigning] = useState(false);

  const { data: detail, isLoading } = useGetTicket(ticketId, {
    query: { enabled: !!ticketId, refetchInterval: 5000, queryKey: getGetTicketQueryKey(ticketId) }
  });

  const replyMutation = useReplyToTicket();
  const noteMutation = useAddTicketNote();
  const statusMutation = useUpdateTicketStatus();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [detail?.messages]);

  useEffect(() => {
    API.listUsers().then(u => setUsers(u.filter(x => x.active))).catch(() => {});
  }, []);

  if (isLoading) return <div className="p-6">Carregando chamado...</div>;
  if (!detail) return <div className="p-6">Chamado não encontrado.</div>;

  const { ticket, messages } = detail;
  const currentBotMode = (detail as any).ticket?.botMode ?? (detail as any).botMode ?? "bot";
  const assignedTo = (ticket as any).assignedTo ?? null;
  const assigneeName = (ticket as any).assigneeName ?? null;

  const handleSend = () => {
    if (mode === "reply" && replyText.trim()) {
      replyMutation.mutate({ id: ticketId, data: { message: replyText } }, {
        onSuccess: () => {
          setReplyText("");
          queryClient.invalidateQueries({ queryKey: getGetTicketQueryKey(ticketId) });
        }
      });
    } else if (mode === "note" && noteText.trim()) {
      noteMutation.mutate({ id: ticketId, data: { content: noteText } }, {
        onSuccess: () => {
          setNoteText(""); setMode("reply");
          queryClient.invalidateQueries({ queryKey: getGetTicketQueryKey(ticketId) });
        }
      });
    }
  };

  const sendCommand = (cmd: string, label: string) => {
    replyMutation.mutate({ id: ticketId, data: { message: cmd } }, {
      onSuccess: () => {
        setCmdFeedback(label);
        setTimeout(() => setCmdFeedback(null), 3000);
        queryClient.invalidateQueries({ queryKey: getGetTicketQueryKey(ticketId) });
      }
    });
  };

  const handleStatusChange = (newStatus: string) => {
    statusMutation.mutate({ id: ticketId, data: { status: newStatus as TicketStatusUpdateStatus } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetTicketQueryKey(ticketId) })
    });
  };

  const handleAssign = async (userId: string) => {
    setAssigning(true);
    try {
      const id = userId === "unassigned" ? null : parseInt(userId);
      await API.assignTicket(ticketId, id);
      queryClient.invalidateQueries({ queryKey: getGetTicketQueryKey(ticketId) });
    } catch { /**/ } finally { setAssigning(false); }
  };

  const renderMessageContent = (msg: typeof messages[0]) => {
    if (msg.type === "text" || msg.type === "note") {
      return <p className="whitespace-pre-wrap">{msg.content}</p>;
    }

    const captionMatch = msg.content.match(/:\s+(.+)$/s);
    const caption = captionMatch?.[1]?.trim() ?? "";

    if (msg.mediaUrl) {
      if (msg.type === "image") {
        return (
          <div className="flex flex-col gap-1.5">
            <a href={msg.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
              <img
                src={msg.mediaUrl}
                alt="Imagem"
                className="max-w-[260px] max-h-60 rounded-lg object-cover cursor-pointer hover:opacity-90 transition-opacity border"
              />
            </a>
            {caption && <p className="text-sm whitespace-pre-wrap">{caption}</p>}
          </div>
        );
      }
      if (msg.type === "audio") {
        return (
          <audio controls src={msg.mediaUrl} className="max-w-[260px]" style={{ height: 40 }} />
        );
      }
      if (msg.type === "video") {
        return (
          <div className="flex flex-col gap-1.5">
            <video controls src={msg.mediaUrl} className="max-w-[260px] max-h-48 rounded-lg border" />
            {caption && <p className="text-sm whitespace-pre-wrap">{caption}</p>}
          </div>
        );
      }
      if (msg.type === "document") {
        return (
          <div className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4 shrink-0 opacity-70" />
            <a href={msg.mediaUrl} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80 truncate">
              {caption || "Documento"}
            </a>
          </div>
        );
      }
    }

    let Icon = FileText;
    if (msg.type === "image") Icon = ImageIcon;
    if (msg.type === "audio") Icon = Music;
    if (msg.type === "video") Icon = Video;
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm font-medium opacity-80">
          <Icon className="h-4 w-4" />
          <span>{mediaTypeLabels[msg.type] ?? msg.type}</span>
        </div>
        <p className="whitespace-pre-wrap">{msg.content}</p>
      </div>
    );
  };

  const modeInfo = botModeLabel[currentBotMode] ?? botModeLabel["bot"];

  // Find attendant name from users list
  const attendant = assignedTo ? users.find(u => u.id === assignedTo) : null;

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] lg:h-screen">
      {/* Header */}
      <header className="flex h-14 items-center gap-4 border-b bg-card px-4 shrink-0">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/tickets"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div className="flex items-center gap-3 font-semibold flex-1 overflow-hidden min-w-0">
          <span className="truncate">{ticket.ticketNumber} — {ticket.clientName || ticket.whatsappPhone}</span>
          <StatusBadge status={ticket.status as any} />
          <Badge className={`${modeInfo.color} text-white text-xs shrink-0`}>{modeInfo.label}</Badge>
        </div>

        {/* Bot controls */}
        <div className="hidden md:flex items-center gap-1 border rounded-md p-1 bg-muted/40">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant={currentBotMode === "human" ? "secondary" : "ghost"} className="h-7 px-2 text-xs"
                onClick={() => sendCommand("/assumir", "Modo humano ativado")} disabled={replyMutation.isPending}>
                <UserCheck className="h-3.5 w-3.5 mr-1 text-amber-500" />/assumir
              </Button>
            </TooltipTrigger>
            <TooltipContent>Atendente assume — bot para</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant={currentBotMode === "bot" ? "secondary" : "ghost"} className="h-7 px-2 text-xs"
                onClick={() => sendCommand("/bot", "Bot reativado")} disabled={replyMutation.isPending}>
                <Bot className="h-3.5 w-3.5 mr-1 text-blue-500" />/bot
              </Button>
            </TooltipTrigger>
            <TooltipContent>Devolver para automação</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant={currentBotMode === "supplier" ? "secondary" : "ghost"} className="h-7 px-2 text-xs"
                onClick={() => sendCommand("/fornecedor", "Modo fornecedor ativado")} disabled={replyMutation.isPending}>
                <Store className="h-3.5 w-3.5 mr-1 text-purple-500" />/fornecedor
              </Button>
            </TooltipTrigger>
            <TooltipContent>Ativar modo fornecedor</TooltipContent>
          </Tooltip>
        </div>

        <Select value={ticket.status} onValueChange={handleStatusChange}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Aberto</SelectItem>
            <SelectItem value="in_progress">Em Atendimento</SelectItem>
            <SelectItem value="resolved">Resolvido</SelectItem>
            <SelectItem value="closed">Fechado</SelectItem>
          </SelectContent>
        </Select>
      </header>

      {cmdFeedback && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-sm px-4 py-2 text-center">
          ✓ {cmdFeedback}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Chat Area */}
        <div className="flex flex-col flex-1 border-r bg-muted/20 relative">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4 max-w-3xl mx-auto pb-4">
              {messages.map((msg) => {
                const isInbound = msg.direction === "inbound";
                const isInternal = msg.direction === "internal";
                return (
                  <div key={msg.id} className={`flex flex-col ${isInbound ? "items-start" : isInternal ? "items-center" : "items-end"}`}>
                    <div className="flex items-baseline gap-2 mb-1 px-1">
                      <span className="text-xs text-muted-foreground font-medium">
                        {isInbound ? ticket.clientName || "Cliente" : msg.senderName || "Sistema"}
                      </span>
                      <span className="text-[10px] text-muted-foreground/70">
                        {format(new Date(msg.createdAt), "HH:mm", { locale: ptBR })}
                      </span>
                    </div>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                      isInbound ? "bg-card border text-card-foreground rounded-tl-sm shadow-sm"
                      : isInternal ? "bg-yellow-500/10 border-yellow-500/30 border border-dashed text-yellow-800 dark:text-yellow-200"
                      : "bg-primary text-primary-foreground rounded-tr-sm shadow-sm"
                    }`}>
                      {renderMessageContent(msg)}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          </ScrollArea>

          {/* Input */}
          <div className="p-4 bg-card border-t shrink-0">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Button variant={mode === "reply" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("reply")} className="h-8 rounded-full">
                  <Send className="h-3 w-3 mr-2" /> Responder ao Cliente
                </Button>
                <Button variant={mode === "note" ? "secondary" : "ghost"} size="sm" onClick={() => setMode("note")} className="h-8 rounded-full">
                  <StickyNote className="h-3 w-3 mr-2 text-yellow-600 dark:text-yellow-500" /> Nota Interna
                </Button>
                <div className="flex md:hidden items-center gap-1 ml-auto">
                  <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => sendCommand("/assumir", "Modo humano ativado")}><UserCheck className="h-3.5 w-3.5 text-amber-500" /></Button>
                  <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => sendCommand("/bot", "Bot reativado")}><Bot className="h-3.5 w-3.5 text-blue-500" /></Button>
                  <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => sendCommand("/fornecedor", "Modo fornecedor ativado")}><Store className="h-3.5 w-3.5 text-purple-500" /></Button>
                </div>
              </div>
              <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); handleSend(); }}>
                {mode === "reply" && (
                  <CannedResponsePicker
                    onSelect={text => setReplyText(text)}
                    clientName={ticket.clientName}
                    attendantName={attendant?.name ?? assigneeName}
                    ticketNumber={ticket.ticketNumber}
                  />
                )}
                <Input
                  placeholder={mode === "reply" ? "Digite uma mensagem para o cliente..." : "Digite uma nota interna..."}
                  value={mode === "reply" ? replyText : noteText}
                  onChange={(e) => mode === "reply" ? setReplyText(e.target.value) : setNoteText(e.target.value)}
                  className={`flex-1 ${mode === "note" ? "border-yellow-500/50 focus-visible:ring-yellow-500 bg-yellow-500/5" : ""}`}
                  disabled={replyMutation.isPending || noteMutation.isPending}
                />
                <Button type="submit"
                  disabled={replyMutation.isPending || noteMutation.isPending || (mode === "reply" && !replyText.trim()) || (mode === "note" && !noteText.trim())}
                  className={mode === "note" ? "bg-yellow-600 hover:bg-yellow-700 text-white" : ""}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="w-80 hidden xl:block bg-card">
          <ScrollArea className="h-full">
            <div className="p-6 space-y-6">
              <div>
                <h3 className="text-lg font-semibold mb-1">Detalhes do Chamado</h3>
                <p className="text-sm text-muted-foreground">{ticket.ticketNumber}</p>
              </div>

              <Separator />

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Cliente</div>
                  <div className="font-medium">{ticket.clientName || "-"}</div>
                  <div className="text-sm font-mono text-muted-foreground">{ticket.whatsappPhone}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Filial</div>
                  <div className="text-sm">{ticket.branchName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Departamento</div>
                  <div className="text-sm">{ticket.departmentName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Categoria</div>
                  <div className="text-sm">{ticket.categoryName || "-"}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Aberto em</div>
                  <div className="text-sm">{format(new Date(ticket.createdAt), "d 'de' MMM 'de' yyyy, HH:mm", { locale: ptBR })}</div>
                </div>
              </div>

              <Separator />

              {/* Atribuição */}
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider flex items-center gap-1">
                  <UserCircle className="h-3.5 w-3.5" /> Técnico Responsável
                </div>
                {assigneeName && (
                  <div className="flex items-center gap-2 mb-2 text-sm font-medium text-green-600 dark:text-green-400">
                    <div className="h-6 w-6 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center text-xs font-semibold">
                      {assigneeName.charAt(0).toUpperCase()}
                    </div>
                    {assigneeName}
                  </div>
                )}
                {assigning ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Atribuindo...
                  </div>
                ) : (
                  <Select value={assignedTo ? String(assignedTo) : "unassigned"} onValueChange={handleAssign}>
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selecionar técnico..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">— Sem atribuição —</SelectItem>
                      {users.map(u => (
                        <SelectItem key={u.id} value={String(u.id)}>{u.name} ({u.roleLabel})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <Separator />

              {/* Modo do Bot */}
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">Modo do Bot</div>
                <Badge className={`${modeInfo.color} text-white mb-3`}>{modeInfo.label}</Badge>
                <div className="flex flex-col gap-2">
                  <Button size="sm" variant="outline" className="justify-start text-amber-600 border-amber-200 hover:bg-amber-50 dark:border-amber-800 dark:hover:bg-amber-950" onClick={() => sendCommand("/assumir", "Modo humano ativado")}>
                    <UserCheck className="h-4 w-4 mr-2" /> /assumir — Bot pausa
                  </Button>
                  <Button size="sm" variant="outline" className="justify-start text-blue-600 border-blue-200 hover:bg-blue-50 dark:border-blue-800 dark:hover:bg-blue-950" onClick={() => sendCommand("/bot", "Bot reativado")}>
                    <Bot className="h-4 w-4 mr-2" /> /bot — Reativar bot
                  </Button>
                  <Button size="sm" variant="outline" className="justify-start text-purple-600 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950" onClick={() => sendCommand("/fornecedor", "Modo fornecedor ativado")}>
                    <Store className="h-4 w-4 mr-2" /> /fornecedor — Modo livre
                  </Button>
                </div>
              </div>

              <Separator />

              <div>
                <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">Descrição</div>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{ticket.description || "Sem descrição."}</p>
              </div>
            </div>
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}
