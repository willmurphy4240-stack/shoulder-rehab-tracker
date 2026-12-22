import { Settings as SettingsIcon } from "lucide-react";
import { useEffect } from "react";
import { HashRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { useSettings } from "@/hooks";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Checkin } from "@/screens/Checkin";
import { Dashboard, RehabHome } from "@/screens/Dashboard";
import { History } from "@/screens/History";
import { HyroxProgress } from "@/screens/HyroxProgress";
import { Library } from "@/screens/Library";
import { LogSession } from "@/screens/LogSession";
import { BackupScreen, SettingsScreen } from "@/screens/SettingsScreen";
import { Setup } from "@/screens/Setup";
import { Summary } from "@/screens/Summary";
import { TrainingJournal } from "@/screens/TrainingJournal";

function Layout({ hasSettings }: { hasSettings: boolean }) {
  const { pathname } = useLocation();
  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollTo.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <header className="mx-auto flex max-w-[730px] items-center justify-between px-4 pt-4 pb-5">
        <NavLink to="/" end className="flex min-h-11 items-center text-sm font-bold tracking-[-0.01em]">
          ← Training journal
        </NavLink>
        {hasSettings && (
          <NavLink
            to="/settings"
            aria-label="Settings"
            className={({ isActive }) => cn("grid h-11 w-11 place-items-center rounded-full border border-border bg-secondary", isActive && "border-primary text-lime")}
          >
            <SettingsIcon className="h-4 w-4" />
          </NavLink>
        )}
      </header>

      <main className="mx-auto max-w-[730px] px-3 pb-[calc(32px+env(safe-area-inset-bottom))] sm:px-4">
        <Outlet />
      </main>
    </div>
  );
}

function AppRoutes({ settings }: { settings: Settings | null }) {
  const { pathname } = useLocation();
  const theme = settings?.theme ?? "dark";
  useEffect(() => {
    const paper = pathname === "/" || pathname === "/hyrox";
    document.documentElement.classList.toggle("dark", !paper && theme === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper ? "#eae1ce" : theme === "dark" ? "#020202" : "#F5F6F7");
    if (paper) window.scrollTo(0, 0);
  }, [pathname, theme]);

  const needsSetup = <Navigate to="/shoulder" replace />;
  return (
    <Routes>
      <Route index element={<TrainingJournal />} />
      <Route path="hyrox" element={<HyroxProgress />} />
      <Route path="/summary" element={settings ? <Summary settings={settings} /> : needsSetup} />
      <Route element={<Layout hasSettings={Boolean(settings)} />}>
        <Route path="shoulder" element={settings ? <RehabHome settings={settings} /> : <Setup />} />
        <Route path="progress" element={settings ? <Dashboard settings={settings} /> : needsSetup} />
        <Route path="log" element={settings ? <LogSession key="new" settings={settings} /> : needsSetup} />
        <Route path="log/:id" element={settings ? <LogSession settings={settings} /> : needsSetup} />
        <Route path="checkin" element={settings ? <Checkin settings={settings} /> : needsSetup} />
        <Route path="history" element={settings ? <History settings={settings} /> : needsSetup} />
        <Route path="exercises" element={settings ? <Library /> : needsSetup} />
        <Route path="settings" element={settings ? <SettingsScreen settings={settings} /> : needsSetup} />
        <Route path="backup" element={<BackupScreen />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const settings = useSettings();
  if (settings === undefined) return null;
  return (
    <HashRouter>
      <AppRoutes settings={settings} />
    </HashRouter>
  );
}
