import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from "@/contexts/AppContext";
import { SupabaseRequiredGate } from "@/components/SupabaseRequiredGate";
import Index from "./pages/Index.tsx";
import TeacherPage from "./pages/TeacherPage.tsx";
import CoordinatorView from "./pages/CoordinatorView.tsx";
import AdminView from "./pages/AdminView.tsx";
import NotFound from "./pages/NotFound.tsx";
import { getCurrentRole, type AppRole } from "./lib/role";

const queryClient = new QueryClient();

const ProtectedRoute = ({
  allowedRoles,
  element,
}: {
  allowedRoles: AppRole[];
  element: JSX.Element;
}) => {
  const role = getCurrentRole();
  if (!allowedRoles.includes(role)) {
    return <Navigate to="/teacher" replace />;
  }
  return element;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AppProvider>
        <SupabaseRequiredGate>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/teacher" replace />} />
            <Route path="/select-role" element={<Index />} />
            <Route path="/teacher" element={<TeacherPage />} />
            <Route
              path="/coordinator"
              element={<ProtectedRoute allowedRoles={['coordinator', 'admin']} element={<CoordinatorView />} />}
            />
            <Route
              path="/admin"
              element={<ProtectedRoute allowedRoles={['admin']} element={<AdminView />} />}
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        </SupabaseRequiredGate>
      </AppProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
