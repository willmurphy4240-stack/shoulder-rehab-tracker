import { Settings as SettingsIcon } from "lucide-react";
import { useEffect } from "react";
import { HashRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { BackupNotice } from "@/components/app/CloudCard";
import { useSettings } from "@/hooks";
import { useCloud } from "@/lib/cloud";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Checkin } from "@/screens/Checkin";
import { Dashboard } from "@/screens/Dashboard";
import { DayPage } from "@/screens/DayPage";
import { History } from "@/screens/History";
import { HyroxProgress } from "@/screens/HyroxProgress";
import { Library } from "@/screens/Library";
import PlanPage from "@/screens/PlanPage";
import { BackupScreen, SettingsScreen } from "@/screens/SettingsScreen";
import { Setup } from "@/screens/Setup";
import { Summary } from "@/screens/Summary";

const TABS = [
  { to: "/", label: "Log", end: true },
  { to: "/progress", label: "Progress", end: false },
  { to: "/history", label: "History", end: false },
];

function Layout() {
  const { pathname } = useLocation();
  const { arrivals } = useCloud();
  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollTo.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <main className="mx-auto max-w-[900px] px-4 pt-4 pb-[calc(88px+env(safe-area-inset-bottom))]">
        <BackupNotice />
        {/* Pages reload when another device's changes arrive, so they never save over them. */}
        <Outlet key={arrivals} />
      </main>

      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-foreground bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-[900px] items-center px-2">
          {TABS.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn("flex h-14 flex-1 items-center justify-center text-[15px]", isActive ? "font-semibold underline decoration-2 underline-offset-8" : "text-muted-foreground")
              }
            >
              {label}
            </NavLink>
          ))}
          <NavLink to="/settings" aria-label="Settings" className={({ isActive }) => cn("flex h-14 w-14 items-center justify-center", !isActive && "text-muted-foreground")}>
            <SettingsIcon className="h-5 w-5" />
          </NavLink>
        </div>
      </nav>
    </div>
  );
}

function AppRoutes({ settings }: { settings: Settings | null }) {
  const needsSetup = <Navigate to="/shoulder" replace />;
  return (
    <Routes>
      <Route path="/summary" element={settings ? <Summary settings={settings} /> : needsSetup} />
      <Route element={<Layout />}>
        <Route index element={<DayPage settings={settings} />} />
        <Route path="progress" element={<Dashboard settings={settings} />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="hyrox" element={<HyroxProgress />} />
        <Route path="history" element={<History settings={settings} />} />
        <Route path="shoulder" element={settings ? <Navigate to="/" replace /> : <Setup />} />
        <Route path="checkin" element={settings ? <Checkin settings={settings} /> : needsSetup} />
        <Route path="exercises" element={settings ? <Library /> : needsSetup} />
        <Route path="settings" element={settings ? <SettingsScreen settings={settings} /> : <BackupScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const settings = useSettings();
  const night = settings?.theme === "night";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", night);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? "#1d1d1b" : "#f8f7f3");
  }, [night]);

  if (settings === undefined) return null;
  return (
    <HashRouter>
      <AppRoutes settings={settings} />
    </HashRouter>
  );
}
