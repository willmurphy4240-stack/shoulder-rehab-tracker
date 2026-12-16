import { ClipboardList, Dumbbell, History as HistoryIcon, House, Settings as SettingsIcon, SquarePen } from "lucide-react";
import { useEffect } from "react";
import { HashRouter, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import { SparkleIcon } from "@/components/ui/fitness-bento-grid";
import { useSettings } from "@/hooks";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Checkin } from "@/screens/Checkin";
import { Dashboard } from "@/screens/Dashboard";
import { History } from "@/screens/History";
import { Library } from "@/screens/Library";
import { LogSession } from "@/screens/LogSession";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { Setup } from "@/screens/Setup";
import { Summary } from "@/screens/Summary";

const TABS = [
  { to: "/", label: "Home", icon: House, end: true },
  { to: "/log", label: "Log", icon: SquarePen, end: false },
  { to: "/checkin", label: "Check-in", icon: ClipboardList, end: false },
  { to: "/history", label: "History", icon: HistoryIcon, end: false },
  { to: "/exercises", label: "Exercises", icon: Dumbbell, end: false },
];

function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollTo.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <header className="mx-auto flex max-w-[730px] items-center justify-between px-4 pt-4 pb-3">
        <NavLink to="/" className="flex items-center gap-2 text-sm font-bold tracking-[-0.01em]">
          <SparkleIcon className="h-5 w-4" color="var(--lime)" />
          Shoulder Rehab
        </NavLink>
        <NavLink
          to="/settings"
          aria-label="Settings"
          className={({ isActive }) => cn("rounded-full border border-border bg-secondary p-2.5", isActive && "border-primary text-lime")}
        >
          <SettingsIcon className="h-4 w-4" />
        </NavLink>
      </header>

      <main className="mx-auto max-w-[730px] px-3 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-4">
        <Outlet />
      </main>

      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-[730px] justify-around px-2">
          {TABS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex min-w-16 flex-col items-center gap-1 px-2 pt-2.5 pb-2 text-[10px] font-semibold",
                  isActive ? "text-lime" : "text-muted-foreground",
                )
              }
            >
              <Icon className="h-[22px] w-[22px]" />
              {label}
            </NavLink>
          ))}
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
        <Route index element={<Dashboard settings={settings} />} />
        <Route path="log" element={<LogSession key="new" settings={settings} />} />
        <Route path="log/:id" element={<LogSession settings={settings} />} />
        <Route path="checkin" element={<Checkin settings={settings} />} />
        <Route path="history" element={<History settings={settings} />} />
        <Route path="exercises" element={<Library />} />
        <Route path="settings" element={<SettingsScreen settings={settings} />} />
        <Route path="*" element={<Dashboard settings={settings} />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const settings = useSettings();
  const theme = settings?.theme ?? "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#020202" : "#F5F6F7");
  }, [theme]);

  if (settings === undefined) return null;
  if (settings === null) return <Setup />;
  return (
    <HashRouter>
      <AppRoutes settings={settings} />
    </HashRouter>
  );
}
