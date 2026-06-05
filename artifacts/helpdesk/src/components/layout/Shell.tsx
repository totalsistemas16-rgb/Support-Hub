import { Link, useLocation } from "wouter";
import { LayoutDashboard, Ticket, MessageSquare, Building2, Layers, Tags, Smartphone, Menu, UserCheck, LogOut, ChevronDown, MessageCircleCode, ShieldCheck, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
}

const navItems: { group: string; items: NavItem[] }[] = [
  {
    group: "Visão Geral",
    items: [
      { title: "Dashboard", href: "/", icon: LayoutDashboard },
      { title: "Chamados", href: "/tickets", icon: Ticket },
    ],
  },
  {
    group: "Configurações",
    items: [
      { title: "WhatsApp", href: "/settings/whatsapp", icon: Smartphone },
      { title: "Filiais", href: "/settings/branches", icon: Building2 },
      { title: "Departamentos", href: "/settings/departments", icon: Layers },
      { title: "Categorias", href: "/settings/categories", icon: Tags },
      { title: "Mensagens Automáticas", href: "/settings/messages", icon: MessageSquare },
      { title: "Respostas Prontas", href: "/settings/canned-responses", icon: MessageCircleCode },
      { title: "Usuários", href: "/settings/usuarios", icon: UserCheck },
      { title: "Papéis e Permissões", href: "/settings/roles", icon: ShieldCheck },
      { title: "Auditoria", href: "/settings/audit", icon: ClipboardList },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador", manager: "Gestor", supervisor: "Supervisor",
  technician: "Técnico", attendant: "Atendente",
};

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();

  const NavContent = () => (
    <div className="flex flex-col gap-6 py-6 px-4 h-full">
      <div className="flex items-center gap-2 px-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Ticket className="h-5 w-5" />
        </div>
        <span className="text-xl font-bold tracking-tight">SuportyHub</span>
      </div>

      <div className="flex flex-col gap-6 flex-1">
        {navItems.map((group) => (
          <div key={group.group} className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase text-sidebar-foreground/50 px-2">
              {group.group}
            </span>
            <div className="flex flex-col gap-1">
              {group.items.map((item) => {
                const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
                return (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                    <div className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                    }`}>
                      <item.icon className="h-4 w-4" />
                      {item.title}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* User footer */}
      {user && (
        <div className="border-t border-sidebar-border pt-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-sidebar-accent/50 transition-colors text-left">
                <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-semibold text-sm shrink-0">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-sidebar-foreground truncate">{user.name}</div>
                  <div className="text-xs text-sidebar-foreground/50">{ROLE_LABELS[user.role] ?? user.role}</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-sidebar-foreground/50 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <div className="px-3 py-2">
                <div className="text-sm font-medium">{user.name}</div>
                <div className="text-xs text-muted-foreground">{ROLE_LABELS[user.role] ?? user.role}</div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive cursor-pointer" onClick={logout}>
                <LogOut className="h-4 w-4 mr-2" /> Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 flex-col border-r bg-sidebar text-sidebar-foreground lg:flex">
        <ScrollArea className="flex-1">
          <NavContent />
        </ScrollArea>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center gap-4 border-b bg-background px-4 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Abrir menu de navegação</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-0 bg-sidebar text-sidebar-foreground border-sidebar-border">
              <ScrollArea className="h-full">
                <NavContent />
              </ScrollArea>
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2 font-semibold flex-1">
            <Ticket className="h-5 w-5 text-primary" />
            <span>SuportyHub</span>
          </div>
          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-sm">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="px-3 py-2">
                  <div className="text-sm font-medium">{user.name}</div>
                  <div className="text-xs text-muted-foreground">{ROLE_LABELS[user.role] ?? user.role}</div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive cursor-pointer" onClick={logout}>
                  <LogOut className="h-4 w-4 mr-2" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </header>

        <main className="flex-1 overflow-auto bg-muted/30">
          {children}
        </main>
      </div>
    </div>
  );
}
