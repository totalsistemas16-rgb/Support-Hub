import { useEffect, useState } from "react";
import { API, type DashboardStats } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";
import {
  Ticket, Clock, CheckCircle, XCircle, TrendingUp, Users,
  Download, FileSpreadsheet, Presentation, Loader2, RefreshCw,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const COLORS = ["#6366f1","#22c55e","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#ec4899","#14b8a6","#f97316","#84cc16"];

const STATUS_LABELS: Record<string, string> = {
  open: "Aberto", in_progress: "Em Atendimento", resolved: "Resolvido", closed: "Fechado",
};

// ─── Export helpers ───────────────────────────────────────────────────────────

function exportCsv(tickets: any[]) {
  const header = ["Chamado","Cliente","Telefone","Filial","Departamento","Categoria","Status","Técnico","Descrição","Criado em","Atualizado em"];
  const rows = tickets.map(t => [
    t.ticket_number, t.client_name ?? "", t.whatsapp_phone,
    t.branch ?? "", t.department ?? "", t.category ?? "",
    STATUS_LABELS[t.status] ?? t.status,
    t.assignee_name ?? "",
    (t.description ?? "").replace(/"/g,"'"),
    t.created_at, t.updated_at,
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url;
  a.download = `helpdesk-${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

function exportPdf(stats: DashboardStats, tickets: any[]) {
  const bar = (items: Array<{ label: string; count: number }>) => {
    const max = Math.max(...items.map(i => i.count), 1);
    return items.map(item =>
      `<div class="bar-row"><span class="bar-label" title="${item.label}">${item.label}</span><div class="bar-bg"><div class="bar-fill" style="width:${Math.round((item.count/max)*100)}%"></div></div><span class="bar-count">${item.count}</span></div>`
    ).join("");
  };

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Relatório SuportyHub</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial,sans-serif;color:#1e1b4b;padding:24px}
h1{font-size:26px;margin-bottom:4px}h2{font-size:15px;color:#6366f1;margin:22px 0 8px;border-bottom:2px solid #e0e7ff;padding-bottom:5px}
.subtitle{color:#64748b;font-size:13px;margin-bottom:20px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
.kpi{background:#f0f0ff;border:1px solid #e0e7ff;border-radius:8px;padding:12px;text-align:center}
.kpi-val{font-size:30px;font-weight:700;color:#6366f1}.kpi-lbl{font-size:11px;color:#64748b;margin-top:2px}
table{width:100%;border-collapse:collapse;font-size:11px}th{background:#6366f1;color:#fff;padding:6px 7px;text-align:left}
td{padding:5px 7px;border-bottom:1px solid #e5e7eb}tr:nth-child(even) td{background:#f8f8ff}
.bar-row{display:flex;align-items:center;gap:6px;margin-bottom:5px;font-size:12px}
.bar-bg{flex:1;background:#e0e7ff;border-radius:3px;height:16px;overflow:hidden}
.bar-fill{height:100%;background:#6366f1;border-radius:3px;min-width:3px}
.bar-count{width:28px;text-align:right;font-weight:600}
.bar-label{width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
@media print{.no-print{display:none}@page{margin:1.2cm;size:A4}}
</style></head><body>
<div class="no-print" style="margin-bottom:14px">
<button onclick="window.print()" style="background:#6366f1;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:13px">🖨️ Imprimir / Salvar PDF</button>
</div>
<h1>📊 SuportyHub — Relatório</h1>
<p class="subtitle">Gerado em ${new Date().toLocaleString("pt-BR")} &nbsp;|&nbsp; Total de chamados: ${stats.totalAll}</p>
<div class="grid">
<div class="kpi"><div class="kpi-val">${stats.totalAll}</div><div class="kpi-lbl">Total Geral</div></div>
<div class="kpi"><div class="kpi-val" style="color:#f59e0b">${stats.totalInProgress}</div><div class="kpi-lbl">Em Atendimento</div></div>
<div class="kpi"><div class="kpi-val" style="color:#22c55e">${stats.totalResolved}</div><div class="kpi-lbl">Resolvidos</div></div>
<div class="kpi"><div class="kpi-val">${stats.totalToday}</div><div class="kpi-lbl">Hoje</div></div>
</div>
<div class="cols">
<div><h2>Por Filial</h2>${bar(stats.byBranch)}</div>
<div><h2>Por Categoria</h2>${bar(stats.byCategory)}</div>
</div>
<div class="cols">
<div><h2>Por Departamento</h2>${bar(stats.byDepartment)}</div>
${stats.byAssignee?.length ? `<div><h2>Por Técnico</h2>${bar(stats.byAssignee)}</div>` : ""}
</div>
${stats.byClient?.length ? `<h2>Top Clientes</h2>${bar(stats.byClient.slice(0,10))}` : ""}
<h2>Chamados Recentes (últimos 50)</h2>
<table><thead><tr><th>Nº</th><th>Cliente</th><th>Filial</th><th>Categoria</th><th>Status</th><th>Técnico</th><th>Criado em</th></tr></thead>
<tbody>${tickets.slice(0,50).map(t =>
  `<tr><td>${t.ticket_number}</td><td>${t.client_name ?? "-"}</td><td>${t.branch ?? "-"}</td><td>${t.category ?? "-"}</td><td>${STATUS_LABELS[t.status] ?? t.status}</td><td>${t.assignee_name ?? "-"}</td><td>${new Date(t.created_at).toLocaleDateString("pt-BR")}</td></tr>`
).join("")}</tbody></table>
</body></html>`;

  const w = window.open("", "_blank");
  if (w) { w.document.write(html); w.document.close(); }
}

async function exportPptx(stats: DashboardStats) {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";

  const today = new Date().toLocaleDateString("pt-BR", { day:"2-digit", month:"long", year:"numeric" });

  // Slide 1: Capa
  let sl = pptx.addSlide();
  sl.background = { color: "1e1b4b" };
  sl.addText("📊 SuportyHub", { x:0.8, y:1.8, w:8.4, h:1, fontSize:40, bold:true, color:"FFFFFF" });
  sl.addText("Relatório de Atendimento Técnico", { x:0.8, y:3.0, w:8.4, h:0.6, fontSize:22, color:"a5b4fc" });
  sl.addText(today, { x:0.8, y:3.8, w:8.4, h:0.4, fontSize:14, color:"64748b" });

  // Slide 2: KPIs
  sl = pptx.addSlide();
  sl.addText("Resumo Executivo", { x:0.5, y:0.3, w:9, h:0.6, fontSize:24, bold:true, color:"1e1b4b" });
  const kpis = [
    { label:"Total", val:String(stats.totalAll), color:"1e1b4b" },
    { label:"Em Atendimento", val:String(stats.totalInProgress), color:"f59e0b" },
    { label:"Resolvidos", val:String(stats.totalResolved), color:"22c55e" },
    { label:"Hoje", val:String(stats.totalToday), color:"6366f1" },
  ];
  kpis.forEach((k, i) => {
    const x = 0.4 + i * 2.3;
    sl.addShape((pptx.ShapeType as any).roundRect, { x, y:1.2, w:2.1, h:1.8, fill:{ color:k.color }, line:{ color:k.color } });
    sl.addText(k.val, { x, y:1.4, w:2.1, h:0.9, fontSize:32, bold:true, color:"FFFFFF", align:"center" });
    sl.addText(k.label, { x, y:2.3, w:2.1, h:0.5, fontSize:11, color:"FFFFFF", align:"center" });
  });

  // Slide 3: Por Filial
  if (stats.byBranch?.length) {
    sl = pptx.addSlide();
    sl.addText("Chamados por Filial", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    sl.addChart((pptx.ChartType as any).bar, [{ name:"Chamados", labels:stats.byBranch.map(b => b.label.slice(0,22)), values:stats.byBranch.map(b => b.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["6366f1"], showLegend:false, dataLabelFontSize:9, catAxisLabelFontSize:8 } as any);
  }

  // Slide 4: Por Categoria
  if (stats.byCategory?.length) {
    sl = pptx.addSlide();
    sl.addText("Chamados por Categoria", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    sl.addChart((pptx.ChartType as any).bar, [{ name:"Chamados", labels:stats.byCategory.map(c => c.label.slice(0,22)), values:stats.byCategory.map(c => c.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["22c55e"], showLegend:false, barDir:"bar", catAxisLabelFontSize:9 } as any);
  }

  // Slide 5: Por Departamento
  if (stats.byDepartment?.length) {
    sl = pptx.addSlide();
    sl.addText("Chamados por Departamento", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    sl.addChart((pptx.ChartType as any).bar, [{ name:"Chamados", labels:stats.byDepartment.map(d => d.label.slice(0,22)), values:stats.byDepartment.map(d => d.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["8b5cf6"], showLegend:false, catAxisLabelFontSize:8 } as any);
  }

  // Slide 6: Top Clientes
  if (stats.byClient?.length) {
    sl = pptx.addSlide();
    sl.addText("Top Clientes", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    const top = stats.byClient.slice(0,10);
    sl.addChart((pptx.ChartType as any).bar, [{ name:"Chamados", labels:top.map(c => c.label), values:top.map(c => c.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["f59e0b"], showLegend:false, barDir:"bar" } as any);
  }

  // Slide 7: Por Técnico
  if (stats.byAssignee?.length) {
    sl = pptx.addSlide();
    sl.addText("Chamados por Técnico", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    sl.addChart((pptx.ChartType as any).bar, [{ name:"Chamados", labels:stats.byAssignee.map(a => a.label), values:stats.byAssignee.map(a => a.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["ef4444"], showLegend:false } as any);
  }

  // Slide 8: Tendência
  if (stats.last30days?.length) {
    sl = pptx.addSlide();
    sl.addText("Tendência — Últimos 30 Dias", { x:0.5, y:0.3, w:9, h:0.6, fontSize:22, bold:true, color:"1e1b4b" });
    sl.addChart((pptx.ChartType as any).line, [{ name:"Chamados", labels:stats.last30days.map(d => d.day.slice(5)), values:stats.last30days.map(d => d.count) }],
      { x:0.5, y:1.1, w:9, h:5.3, chartColors:["6366f1"], showLegend:false } as any);
  }

  await pptx.writeFile({ fileName: `helpdesk-${new Date().toISOString().slice(0,10)}.pptx` });
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"csv"|"pdf"|"pptx"|null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [s, t] = await Promise.all([API.stats(), API.exportTickets()]);
      setStats(s); setTickets(t);
    } catch { /**/ } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleExport = async (type: "csv"|"pdf"|"pptx") => {
    if (!stats) return;
    setExporting(type);
    try {
      if (type === "csv") exportCsv(tickets);
      else if (type === "pdf") exportPdf(stats, tickets);
      else await exportPptx(stats);
    } catch (e) { console.error(e); }
    finally { setExporting(null); }
  };

  if (loading || !stats) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const kpiCards = [
    { label:"Abertos",       value:stats.totalOpen,       icon:Ticket,      color:"text-blue-500",   bg:"bg-blue-500/10" },
    { label:"Em Atendimento",value:stats.totalInProgress, icon:Clock,       color:"text-amber-500",  bg:"bg-amber-500/10" },
    { label:"Resolvidos",    value:stats.totalResolved,   icon:CheckCircle, color:"text-green-500",  bg:"bg-green-500/10" },
    { label:"Fechados",      value:stats.totalClosed,     icon:XCircle,     color:"text-gray-500",   bg:"bg-gray-500/10" },
    { label:"Hoje",          value:stats.totalToday,      icon:TrendingUp,  color:"text-purple-500", bg:"bg-purple-500/10" },
    { label:"Total Geral",   value:stats.totalAll,        icon:Users,       color:"text-primary",    bg:"bg-primary/10" },
    { label:"Reabertos",     value:stats.totalReopened ?? 0,   icon:TrendingUp,  color:"text-orange-500", bg:"bg-orange-500/10" },
    { label:"Transferências",value:stats.totalTransfers ?? 0,  icon:Users,       color:"text-cyan-500",   bg:"bg-cyan-500/10" },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Visão completa do suporte de TI</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Atualizar
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("csv")} disabled={!!exporting}>
            {exporting === "csv" ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />}
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("pdf")} disabled={!!exporting}>
            {exporting === "pdf" ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Download className="h-3.5 w-3.5 mr-1" />}
            PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("pptx")} disabled={!!exporting}>
            {exporting === "pptx" ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Presentation className="h-3.5 w-3.5 mr-1" />}
            PowerPoint
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-4">
        {kpiCards.map(card => (
          <Card key={card.label}>
            <CardContent className="p-4">
              <div className={`inline-flex p-2 rounded-lg ${card.bg} mb-2`}>
                <card.icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <div className={`text-2xl font-bold ${card.color}`}>{card.value}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{card.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tempos médios */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {stats.avgResolutionHours !== null && (
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <Clock className="h-5 w-5 text-muted-foreground shrink-0" />
              <div>
                <span className="font-semibold">{stats.avgResolutionHours.toFixed(1)}h</span>
                <span className="text-sm text-muted-foreground ml-1.5">tempo médio de resolução</span>
              </div>
            </CardContent>
          </Card>
        )}
        {(stats.avgFirstResponseHours ?? null) !== null && (
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              <Clock className="h-5 w-5 text-amber-500 shrink-0" />
              <div>
                <span className="font-semibold text-amber-600">{((stats.avgFirstResponseHours ?? 0) * 60).toFixed(0)}min</span>
                <span className="text-sm text-muted-foreground ml-1.5">tempo médio de 1ª resposta</span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Tabs de análise */}
      <Tabs defaultValue="filiais">
        <TabsList className="flex-wrap h-auto gap-1 bg-muted/50">
          <TabsTrigger value="filiais">Filiais</TabsTrigger>
          <TabsTrigger value="categorias">Categorias</TabsTrigger>
          <TabsTrigger value="departamentos">Departamentos</TabsTrigger>
          <TabsTrigger value="clientes">Clientes</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
          <TabsTrigger value="tendencia">Tendência</TabsTrigger>
        </TabsList>

        {/* Filiais */}
        <TabsContent value="filiais" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total por Filial</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={stats.byBranch} layout="vertical" margin={{ left:0, right:20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11 }} />
                    <YAxis type="category" dataKey="label" width={170} tick={{ fontSize:10 }} />
                    <Tooltip formatter={(v: any) => [v, "Chamados"]} />
                    <Bar dataKey="count" fill="#6366f1" radius={[0,4,4,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Abertos por Filial</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={stats.openByBranch} layout="vertical" margin={{ left:0, right:20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11 }} />
                    <YAxis type="category" dataKey="label" width={170} tick={{ fontSize:10 }} />
                    <Tooltip formatter={(v: any) => [v, "Em aberto"]} />
                    <Bar dataKey="count" fill="#f59e0b" radius={[0,4,4,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Categorias */}
        <TabsContent value="categorias" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Por Categoria</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={stats.byCategory} layout="vertical" margin={{ left:0, right:20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11 }} />
                    <YAxis type="category" dataKey="label" width={230} tick={{ fontSize:10 }} />
                    <Tooltip formatter={(v: any) => [v, "Chamados"]} />
                    <Bar dataKey="count" fill="#22c55e" radius={[0,4,4,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Distribuição</CardTitle></CardHeader>
              <CardContent className="flex items-center justify-center">
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie data={stats.byCategory.filter(c => c.count > 0)} cx="50%" cy="50%" outerRadius={110} dataKey="count" nameKey="label" label={({ label, percent }) => `${(label as string).slice(0,12)} ${((percent as number)*100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                      {stats.byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Departamentos */}
        <TabsContent value="departamentos" className="mt-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Por Departamento</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={360}>
                <BarChart data={stats.byDepartment} margin={{ bottom:50 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize:9 }} interval={0} />
                  <YAxis tick={{ fontSize:11 }} />
                  <Tooltip formatter={(v: any) => [v, "Chamados"]} />
                  <Bar dataKey="count" radius={[4,4,0,0]}>
                    {stats.byDepartment.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Clientes */}
        <TabsContent value="clientes" className="mt-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Top 15 Clientes por Volume</CardTitle></CardHeader>
            <CardContent>
              {stats.byClient.length === 0 ? (
                <div className="text-center text-muted-foreground py-12 text-sm">Nenhum dado disponível ainda.</div>
              ) : (
                <ResponsiveContainer width="100%" height={360}>
                  <BarChart data={stats.byClient} layout="vertical" margin={{ left:0, right:24 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:11 }} />
                    <YAxis type="category" dataKey="label" width={160} tick={{ fontSize:11 }} />
                    <Tooltip formatter={(v: any) => [v, "Chamados"]} />
                    <Bar dataKey="count" radius={[0,4,4,0]}>
                      {stats.byClient.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Equipe */}
        <TabsContent value="equipe" className="mt-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Chamados por Técnico / Atendente</CardTitle></CardHeader>
            <CardContent>
              {stats.byAssignee.length === 0 ? (
                <div className="text-center text-muted-foreground py-12 text-sm">
                  Nenhum chamado atribuído ainda.
                  <br />Atribua chamados na tela de detalhes.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={stats.byAssignee} margin={{ bottom:20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize:11 }} />
                    <YAxis tick={{ fontSize:11 }} />
                    <Tooltip formatter={(v: any) => [v, "Chamados"]} />
                    <Bar dataKey="count" radius={[4,4,0,0]}>
                      {stats.byAssignee.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tendência */}
        <TabsContent value="tendencia" className="mt-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Novos Chamados — Últimos 30 Dias</CardTitle></CardHeader>
            <CardContent>
              {stats.last30days.length === 0 ? (
                <div className="text-center text-muted-foreground py-12 text-sm">Sem dados nos últimos 30 dias.</div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={stats.last30days} margin={{ bottom:20, right:12 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize:10 }} tickFormatter={d => d.slice(5)} />
                    <YAxis tick={{ fontSize:11 }} allowDecimals={false} />
                    <Tooltip
                      labelFormatter={d => format(new Date((d as string) + "T00:00:00"), "d 'de' MMMM", { locale: ptBR })}
                      formatter={(v: any) => [v, "Chamados"]}
                    />
                    <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2.5} dot={{ r:3, fill:"#6366f1" }} activeDot={{ r:5 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
