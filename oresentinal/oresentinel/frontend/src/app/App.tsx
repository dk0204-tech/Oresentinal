import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMe, useMeta } from "../services/queries";
import { useUi } from "../stores/ui";
import { Shell } from "../components/layout/Shell";
import { Login } from "../routes/Login";
import { NotFound } from "../routes/NotFound";
import { Spinner } from "../components/ui";

const Landing = lazy(() => import("../cinematic/Landing"));
const Dashboard = lazy(() => import("../routes/Dashboard"));
const Detection = lazy(() => import("../routes/Detection"));
const Risk = lazy(() => import("../routes/Risk"));
const Incidents = lazy(() => import("../routes/Incidents"));
const Analytics = lazy(() => import("../routes/Analytics"));
const Copilot = lazy(() => import("../routes/Copilot"));
const SystemHealth = lazy(() => import("../routes/SystemHealth"));
const SettingsPage = lazy(() => import("../routes/Settings"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const status = (error as { status?: number }).status;
        if (status === 401 || status === 403 || status === 404) return false;
        return failureCount < 2;
      },
    },
  },
});

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return null;
}

function ScreenFallback({ label = "Loading workspace" }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-void">
      <div className="flex flex-col items-center gap-3">
        <img src="/assets/brand/emblem.svg" alt="" className="h-10 w-10 opacity-80" />
        <Spinner label={label} />
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) {
    return (
      <div className="flex h-screen items-center justify-center bg-void">
        <Spinner label="Checking session" />
      </div>
    );
  }
  if (me.isError || !me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}

function ShellRoutes() {
  const meta = useMeta();
  useEffect(() => {
    if (meta.data) {
      document.documentElement.dataset.environment = meta.data.environment;
    }
  }, [meta.data]);

  return (
    <Routes>
      <Route element={<RequireAuth><Shell /></RequireAuth>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/detection" element={<Detection />} />
        <Route path="/detection/:runId" element={<Detection />} />
        <Route path="/risk" element={<Risk />} />
        <Route path="/incidents" element={<Incidents />} />
        <Route path="/incidents/:code" element={<Incidents />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/copilot" element={<Copilot />} />
        <Route path="/system-health" element={<SystemHealth />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function ReduceMotionSync() {
  const reduceMotion = useUi((state) => state.reduceMotion);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ScrollToTop />
        <ReduceMotionSync />
        <Suspense fallback={<ScreenFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/*" element={<ShellRoutes />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
