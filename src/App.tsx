import { Settings as SettingsIcon } from "lucide-react";
import { useEffect } from "react";
import { HashRouter, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { useSettings } from "@/hooks";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Checkin } from "@/screens/Checkin";
import { Dashboard } from "@/screens/Dashboard";
import { DayPage } from "@/screens/DayPage";
import { History } from "@/screens/History";
import { Library } from "@/screens/Library";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { Setup } from "@/screens/Setup";
import { Summary } from "@/screens/Summary";

const TABS = [
  { to: "/", label: "Log", end: true },
  { to: "/progress", label: "Progress", end: false },
  { to: "/history", label: "History", end: false },
];

function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollTo.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <main className="mx-auto max-w-[900px] px-4 pt-4 pb-[calc(88px+env(safe-area-inset-bottom))]">
        <Outlet />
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

function AppRoutes({ settings }: { settings: Settings }) {
  return (
    <Routes>
      <Route path="/summary" element={<Summary settings={settings} />} />
      <Route element={<Layout />}>
        <Route index element={<DayPage settings={settings} />} />
        <Route path="progress" element={<Dashboard settings={settings} />} />
        <Route path="checkin" element={<Checkin settings={settings} />} />
        <Route path="history" element={<History settings={settings} />} />
        <Route path="exercises" element={<Library />} />
        <Route path="settings" element={<SettingsScreen settings={settings} />} />
        <Route path="*" element={<DayPage settings={settings} />} />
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
  if (settings === null) return <Setup />;
  return (
    <HashRouter>
      <AppRoutes settings={settings} />
    </HashRouter>
  );
}
