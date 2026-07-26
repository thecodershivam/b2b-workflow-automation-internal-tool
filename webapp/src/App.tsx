import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { GuestRoute } from "@/components/GuestRoute";
import Login from "./pages/Login";
import Overview from "./pages/Overview";
import Clients from "./pages/Clients";
import ClientDetail from "./pages/ClientDetail";
import DailyQueue from "./pages/DailyQueue";
import DailyOps from "./pages/DailyOps";
import Replies from "./pages/Replies";
import JobsList from "./pages/JobsList";
import TemplateLibrary from "./pages/TemplateLibrary";
import CvTool from "./pages/CvTool";
import LinkedinTool from "./pages/LinkedinTool";
import LinkedinOutreach from "./pages/LinkedinOutreach";
import Campaigns from "./pages/Campaigns";
import DailySop from "./pages/DailySop";
import Team from "./pages/Team";
import TeamMetrics from "./pages/TeamMetrics";
import PublicDashboard from "./pages/PublicDashboard";
import LinkedinReportShare from "./pages/LinkedinReportShare";
import WeeklyReportShare from "./pages/WeeklyReportShare";
import { Onboarding } from "./pages/Onboarding";
import NotFound from "./pages/NotFound";
import { AdminRoute } from "@/components/AdminRoute";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          {/* Auth */}
          <Route
            path="/login"
            element={
              <GuestRoute>
                <Login />
              </GuestRoute>
            }
          />

          {/* Public routes - no auth */}
          <Route path="/share/:slug" element={<PublicDashboard />} />
          <Route path="/share/linkedin/:token" element={<LinkedinReportShare />} />
          <Route path="/share/weekly/:token" element={<WeeklyReportShare />} />
          <Route path="/onboard" element={<Onboarding />} />

          {/* App (protected) */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Overview />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientDetail />} />
            <Route path="/queue" element={<DailyQueue />} />
            <Route path="/daily-ops" element={<DailyOps />} />
            <Route path="/replies" element={<Replies />} />
            <Route path="/jobs" element={<JobsList />} />
            <Route path="/templates" element={<TemplateLibrary />} />
            <Route path="/tools/cv" element={<CvTool />} />
            <Route path="/tools/linkedin" element={<LinkedinTool />} />
            <Route path="/linkedin-queue" element={<LinkedinOutreach />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/sop" element={<DailySop />} />
            <Route path="/team" element={<AdminRoute><Team /></AdminRoute>} />
            <Route path="/team-metrics" element={<AdminRoute><TeamMetrics /></AdminRoute>} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
