import { useState, useEffect } from "react";
import { API, type Ticket } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { StatusBadge } from "@/components/StatusBadge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Search, ChevronLeft, ChevronRight, Filter, X } from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface FilterState {
  status: string;
  branchId: string;
  departmentId: string;
  categoryId: string;
  assignedTo: string;
}

const EMPTY_FILTERS: FilterState = {
  status: "all",
  branchId: "all",
  departmentId: "all",
  categoryId: "all",
  assignedTo: "all",
};

export default function Tickets() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 400);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [branches, setBranches] = useState<Array<{ id: number; name: string }>>([]);
  const [departments, setDepartments] = useState<Array<{ id: number; name: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: number; name: string }>>([]);

  const LIMIT = 50;

  const activeFilterCount = Object.values(filters).filter(v => v !== "all").length;

  useEffect(() => {
    Promise.all([
      API.listBranches(),
      API.listDepartments(),
      API.listCategories(),
      API.listUsers(),
    ]).then(([b, d, c, u]) => {
      setBranches(b.filter(x => x.active));
      setDepartments(d.filter(x => x.active));
      setCategories(c.filter(x => x.active));
      setUsers(u.filter(x => x.active));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params: Record<string, any> = {
      page,
      limit: LIMIT,
      search: debouncedSearch || undefined,
      status: filters.status !== "all" ? filters.status : undefined,
      branchId: filters.branchId !== "all" ? parseInt(filters.branchId) : undefined,
      departmentId: filters.departmentId !== "all" ? parseInt(filters.departmentId) : undefined,
      categoryId: filters.categoryId !== "all" ? parseInt(filters.categoryId) : undefined,
      assignedTo: filters.assignedTo !== "all" ? parseInt(filters.assignedTo) : undefined,
    };
    API.listTickets(params)
      .then(data => { setTickets(data.tickets); setTotal(data.total); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [debouncedSearch, filters, page]);

  const setFilter = (key: keyof FilterState, val: string) => {
    setFilters(f => ({ ...f, [key]: val }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSearch("");
    setPage(1);
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="p-6 space-y-4 flex flex-col h-[calc(100vh-3.5rem)] lg:h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Chamados</h1>
          <p className="text-muted-foreground text-sm">
            {total > 0 ? `${total} chamado${total !== 1 ? "s" : ""} encontrado${total !== 1 ? "s" : ""}` : "Gerencie as solicitações de suporte."}
          </p>
        </div>
      </div>

      {/* Filters bar */}
      <div className="shrink-0 space-y-2">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar chamados..."
              className="pl-9 h-9"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>

          <Select value={filters.status} onValueChange={v => setFilter("status", v)}>
            <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="open">Aberto</SelectItem>
              <SelectItem value="in_progress">Em Atendimento</SelectItem>
              <SelectItem value="resolved">Resolvido</SelectItem>
              <SelectItem value="closed">Fechado</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filters.branchId} onValueChange={v => setFilter("branchId", v)}>
            <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Filial" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as filiais</SelectItem>
              {branches.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filters.departmentId} onValueChange={v => setFilter("departmentId", v)}>
            <SelectTrigger className="w-[155px] h-9"><SelectValue placeholder="Departamento" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os depto.</SelectItem>
              {departments.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filters.categoryId} onValueChange={v => setFilter("categoryId", v)}>
            <SelectTrigger className="w-[145px] h-9"><SelectValue placeholder="Categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as categ.</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filters.assignedTo} onValueChange={v => setFilter("assignedTo", v)}>
            <SelectTrigger className="w-[145px] h-9"><SelectValue placeholder="Responsável" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os resp.</SelectItem>
              {users.map(u => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
            </SelectContent>
          </Select>

          {(activeFilterCount > 0 || search) && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 gap-1 text-muted-foreground">
              <X className="h-3.5 w-3.5" />
              Limpar
              {activeFilterCount > 0 && (
                <Badge variant="secondary" className="h-4 px-1 text-[10px]">{activeFilterCount}</Badge>
              )}
            </Button>
          )}
        </div>
      </div>

      <div className="border rounded-md bg-card flex-1 overflow-hidden flex flex-col min-h-0">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow>
                <TableHead className="w-24">Chamado</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead className="hidden md:table-cell">Filial</TableHead>
                <TableHead className="hidden lg:table-cell">Categoria</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Responsável</TableHead>
                <TableHead className="hidden sm:table-cell">Abertura</TableHead>
                <TableHead className="hidden md:table-cell">Última msg.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 8 }).map((_, j) => (
                      <TableCell key={j}><Skeleton className="h-4 w-full max-w-[120px]" /></TableCell>
                    ))}
                  </TableRow>
                ))
              ) : tickets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <Filter className="h-8 w-8 mx-auto mb-2 opacity-20" />
                    Nenhum chamado encontrado com os filtros aplicados.
                  </TableCell>
                </TableRow>
              ) : (
                tickets.map((ticket) => (
                  <TableRow key={ticket.id} className="cursor-pointer hover:bg-muted/50 transition-colors">
                    <TableCell>
                      <Link href={`/tickets/${ticket.id}`} className="block font-medium text-primary">
                        #{ticket.ticketNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/tickets/${ticket.id}`} className="block">
                        <div className="font-medium text-sm">{ticket.clientName || "Desconhecido"}</div>
                        <div className="text-xs text-muted-foreground">{ticket.whatsappPhone}</div>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Link href={`/tickets/${ticket.id}`} className="block text-sm text-muted-foreground">
                        {ticket.branchName || "-"}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Link href={`/tickets/${ticket.id}`} className="block text-sm text-muted-foreground">
                        {ticket.categoryName || "-"}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/tickets/${ticket.id}`} className="block">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={ticket.status as any} />
                          {ticket.reopenCount > 0 && (
                            <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 text-amber-600 border-amber-300">
                              ↺{ticket.reopenCount}
                            </Badge>
                          )}
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Link href={`/tickets/${ticket.id}`} className="block text-sm text-muted-foreground">
                        {ticket.assigneeName || <span className="italic opacity-50">Não atribuído</span>}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Link href={`/tickets/${ticket.id}`} className="block text-sm text-muted-foreground">
                        {format(new Date(ticket.createdAt), "d MMM yyyy", { locale: ptBR })}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Link href={`/tickets/${ticket.id}`} className="block text-sm text-muted-foreground">
                        {ticket.lastMessageAt ? format(new Date(ticket.lastMessageAt), "d MMM, HH:mm", { locale: ptBR }) : "-"}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="border-t px-4 py-2 flex items-center justify-between text-sm text-muted-foreground shrink-0">
            <span>Página {page} de {totalPages}</span>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
