import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Shell } from "@/components/layout/Shell";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import NotFound from "@/pages/not-found";
import { Loader2 } from "lucide-react";

import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Tickets from "@/pages/Tickets";
import TicketDetail from "@/pages/TicketDetail";
import Whatsapp from "@/pages/Settings/Whatsapp";
import Branches from "@/pages/Settings/Branches";
import Departments from "@/pages/Settings/Departments";
import Categories from "@/pages/Settings/Categories";
import Messages from "@/pages/Settings/Messages";
import Usuarios from "@/pages/Settings/Usuarios";
import CannedResponses from "@/pages/Settings/CannedResponses";
import Roles from "@/pages/Settings/Roles";
import Audit from "@/pages/Settings/Audit";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

function AppRouter() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <Shell>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/tickets" component={Tickets} />
        <Route path="/tickets/:id" component={TicketDetail} />
        <Route path="/settings/whatsapp" component={Whatsapp} />
        <Route path="/settings/branches" component={Branches} />
        <Route path="/settings/departments" component={Departments} />
        <Route path="/settings/categories" component={Categories} />
        <Route path="/settings/messages" component={Messages} />
        <Route path="/settings/usuarios" component={Usuarios} />
        <Route path="/settings/canned-responses" component={CannedResponses} />
        <Route path="/settings/roles" component={Roles} />
        <Route path="/settings/audit" component={Audit} />
        <Route component={NotFound} />
      </Switch>
    </Shell>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
