import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronDown,
  Command,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Search,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { useEquipment, useMe, useMeta, useNotifications } from "../../services/queries";
import { useUi } from "../../stores/ui";
import { Badge, IconButton, OriginBadge, Select, cn } from "../ui";
import { relativeTime } from "../../lib/format";

const NAV = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/detection", label: "Detection", icon: ScanLine },
  { to: "/risk", label: "Risk analysis", icon: Gauge },
  { to: "/incidents", label: "Incidents", icon: ShieldAlert },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/copilot", label: "Copilot", icon: Bot },
  { to: "/system-health", label: "System health", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings },
];

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 180, label: "180 days" },
];

function Rail({ mobile }: { mobile?: boolean }) {
  const meta = useMeta();
  if (mobile) return null;
  return (
    <nav
      aria-label="Primary"
      className="relative z-30 hidden w-[var(--rail-w)] shrink-0 flex-col items-center border-r border-line/70 bg-obsidian md:flex"
    >
      <Link to="/" className="mt-3 mb-3 flex h-9 w-9 items-center justify-center" aria-label="OreSentinel home">
        <img src="/assets/brand/emblem.svg" alt="" className="h-8 w-8" />
      </Link>
      <ul className="flex w-full flex-col items-center gap-0.5">
        {NAV.map((item) => (
          <li key={item.to} className="w-full">
            <NavLink
              to={item.to}
              title={item.label}
              aria-label={item.label}
              className={({ isActive }) =>
                cn(
                  "relative flex h-10 w-full items-center justify-center text-muted transition-colors hover:bg-elevated/50 hover:text-mineral",
                  isActive && "bg-elevated/70 text-copper",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? <span className="absolute left-0 top-1.5 h-7 w-[2px] bg-copper" aria-hidden /> : null}
                  <item.icon size={17} strokeWidth={1.6} />
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col items-center gap-2 pb-3">
        <span className="mono rotate-180 text-[9px] uppercase tracking-[0.3em] text-muted/40 [writing-mode:vertical-rl]">
          {meta.data?.version ?? "1.0.0"}
        </span>
      </div>
    </nav>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const collapsed = useUi((state) => state.sidebarCollapsed);
  const equipmentId = useUi((state) => state.equipmentId);
  const setEquipmentId = useUi((state) => state.setEquipmentId);
  const includeDemo = useUi((state) => state.includeDemo);
  const setIncludeDemo = useUi((state) => state.setIncludeDemo);
  const equipment = useEquipment();
  const meta = useMeta();
  const selected = equipment.data?.equipment.find((item) => item.id === equipmentId) ?? equipment.data?.equipment[0];

  if (collapsed) return null;

  return (
    <aside className="flex w-[var(--sidebar-w)] shrink-0 flex-col border-r border-line/70 bg-obsidian/80">
      <div className="border-b border-line/60 px-4 py-3.5">
        <Link to="/" className="block" onClick={onNavigate}>
          <div className="text-[13px] font-semibold tracking-[0.18em] text-mineral">ORESENTINEL</div>
          <div className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted/70">Boulder intelligence</div>
        </Link>
      </div>

      <div className="border-b border-line/60 px-3 py-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted">Equipment context</span>
          <Link to="/settings" className="text-[10px] text-muted/60 hover:text-copper" onClick={onNavigate}>
            Configure
          </Link>
        </div>
        <Select
          aria-label="Active equipment"
          value={equipmentId ?? equipment.data?.equipment[0]?.id ?? ""}
          onChange={(event) => setEquipmentId(Number(event.target.value))}
          className="text-[12px]"
        >
          {(equipment.data?.equipment ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.code} · {item.name}
            </option>
          ))}
        </Select>
        {selected ? (
          <dl className="mt-2.5 space-y-1 text-[10.5px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted/70">Warning</dt>
              <dd className="numeric text-warning">{selected.warning_threshold_mm} mm</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted/70">Maximum</dt>
              <dd className="numeric text-critical">{selected.max_threshold_mm} mm</dd>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <dt className="text-muted/70">Thresholds</dt>
              <dd>
                <Badge tone={selected.threshold_verified ? "healthy" : "warning"}>
                  {selected.threshold_verified ? "Verified" : "Demo values"}
                </Badge>
              </dd>
            </div>
          </dl>
        ) : null}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Sections">
        <ul className="space-y-0.5">
          {NAV.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 border-l-2 border-transparent px-2.5 py-[7px] text-[12.5px] text-muted transition-colors hover:bg-elevated/40 hover:text-mineral",
                    isActive && "border-copper bg-elevated/50 text-mineral",
                  )
                }
              >
                <item.icon size={14} strokeWidth={1.6} />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="mt-4 border-t border-line/50 px-2 pt-3">
          <div className="mb-2 text-[10px] uppercase tracking-[0.14em] text-muted/70">Data environment</div>
          <div className="flex items-center gap-1.5">
            <Badge tone="info" dot>
              Demo records
            </Badge>
            <Badge tone="healthy" dot>
              Measured uploads
            </Badge>
          </div>
          <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[11px] text-muted">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(event) => setIncludeDemo(event.target.checked)}
              className="mt-[2px] accent-[#d28c5b]"
            />
            Include demo data in analytics
          </label>
          <p className="mt-1.5 text-[10px] leading-snug text-muted/60">
            Demo and measured records are always labelled separately.
          </p>
        </div>
      </nav>

      <div className="border-t border-line/60 px-3 py-2.5">
        <div className="flex items-center justify-between text-[10px] text-muted/70">
          <span className="mono">{meta.data?.version ?? "—"}</span>
          <button className="hover:text-copper" onClick={() => useUi.getState().setCommandOpen(true)}>
            Ctrl K
          </button>
        </div>
      </div>
    </aside>
  );
}

function NotificationsPanel() {
  const open = useUi((state) => state.notificationsOpen);
  const setOpen = useUi((state) => state.setNotificationsOpen);
  const notifications = useNotifications();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, setOpen]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      className="absolute right-2 top-[calc(var(--topbar-h)-2px)] z-50 w-[340px] border border-line bg-obsidian shadow-[0_18px_50px_rgba(0,0,0,0.55)]"
      role="dialog"
      aria-label="Notifications"
    >
      <div className="flex items-center justify-between border-b border-line/70 px-3 py-2">
        <span className="text-[10px] uppercase tracking-[0.14em] text-muted">Attention</span>
        <span className="text-[10px] text-muted/60">{notifications.data?.count ?? 0} items</span>
      </div>
      <ul className="max-h-[360px] overflow-y-auto">
        {(notifications.data?.notifications ?? []).map((item) => (
          <li key={item.id} className="border-b border-line/40 last:border-0">
            <Link
              to={item.href}
              onClick={() => setOpen(false)}
              className="flex gap-2.5 px-3 py-2.5 transition-colors hover:bg-elevated/40"
            >
              <span
                className={cn(
                  "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                  item.severity === "critical" ? "bg-critical" : item.severity === "warning" ? "bg-warning" : "bg-info",
                )}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block truncate text-[12px] text-mineral">{item.title}</span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">{item.detail}</span>
                <span className="mono mt-1 block text-[9.5px] text-muted/60">{relativeTime(item.at)}</span>
              </span>
            </Link>
          </li>
        ))}
        {!notifications.data?.notifications.length ? (
          <li className="px-3 py-6 text-center text-[11.5px] text-muted">Nothing needs attention.</li>
        ) : null}
      </ul>
    </div>
  );
}

function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe();
  const meta = useMeta();
  const notifications = useNotifications();
  const equipment = useEquipment();
  const equipmentId = useUi((state) => state.equipmentId);
  const setEquipmentId = useUi((state) => state.setEquipmentId);
  const days = useUi((state) => state.days);
  const setDays = useUi((state) => state.setDays);
  const setCommandOpen = useUi((state) => state.setCommandOpen);
  const notificationsOpen = useUi((state) => state.notificationsOpen);
  const setNotificationsOpen = useUi((state) => state.setNotificationsOpen);
  const [menuOpen, setMenuOpen] = useState(false);
  const title = NAV.find((item) => location.pathname.startsWith(item.to))?.label ?? "Workspace";

  const unread = notifications.data?.notifications.length ?? 0;

  return (
    <header className="relative z-40 flex h-[var(--topbar-h)] shrink-0 items-center gap-3 border-b border-line/70 bg-obsidian/90 px-3 backdrop-blur">
      <IconButton label="Open navigation" className="md:hidden" onClick={onOpenMobileNav}>
        <Menu size={16} />
      </IconButton>
      <div className="hidden items-center gap-2 lg:flex">
        <span className="text-[10px] uppercase tracking-[0.16em] text-muted/60">Workspace</span>
        <span className="text-muted/30">/</span>
        <span className="text-[12px] text-mineral">{title}</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Select
          aria-label="Equipment filter"
          value={equipmentId ?? ""}
          onChange={(event) => setEquipmentId(event.target.value ? Number(event.target.value) : null)}
          className="hidden h-8 w-[168px] text-[11.5px] lg:block"
        >
          <option value="">All equipment</option>
          {(equipment.data?.equipment ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.code}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Time range"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          className="h-8 w-[104px] text-[11.5px]"
        >
          {RANGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <button
          onClick={() => setCommandOpen(true)}
          className="hidden h-8 items-center gap-2 border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:border-[#4a555c] hover:text-mineral md:flex"
        >
          <Search size={13} />
          <span className="hidden xl:inline">Search or jump to…</span>
          <kbd className="mono ml-2 border border-line/70 px-1 text-[9.5px] text-muted/60">⌘K</kbd>
        </button>
        <div className="relative">
          <IconButton
            label={`Notifications (${unread})`}
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative"
          >
            <Bell size={16} />
            {unread ? (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-copper" aria-hidden />
            ) : null}
          </IconButton>
          <NotificationsPanel />
        </div>
        <div className="hidden items-center gap-2 border-l border-line/60 pl-2 xl:flex">
          <OriginBadge origin="DEMO" compact />
          <div className="text-[10px] leading-tight text-muted/70">
            <div>Last refresh</div>
            <div className="mono text-[10px] text-mineral/80">
              {new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
            </div>
          </div>
        </div>
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex h-8 items-center gap-1.5 border border-line px-2 text-[11.5px] text-muted hover:text-mineral"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="flex h-5 w-5 items-center justify-center bg-elevated text-[9.5px] text-copper">
              {(me.data?.user.name ?? "?").slice(0, 1)}
            </span>
            <span className="hidden max-w-[110px] truncate sm:inline">{me.data?.user.name ?? "Signed in"}</span>
            <ChevronDown size={12} />
          </button>
          {menuOpen ? (
            <div
              className="absolute right-0 top-9 z-50 w-[220px] border border-line bg-obsidian shadow-xl"
              role="menu"
            >
              <div className="border-b border-line/60 px-3 py-2">
                <div className="truncate text-[12px] text-mineral">{me.data?.user.email}</div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <Badge tone="copper">{me.data?.user.role ?? "—"}</Badge>
                  <span className="text-[10px] text-muted/60">{meta.data?.environment}</span>
                </div>
              </div>
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] text-muted hover:bg-elevated/50 hover:text-mineral"
                onClick={async () => {
                  await queryClient.cancelQueries();
                  await api.logout();
                  queryClient.clear();
                  navigate("/login");
                }}
              >
                <LogOut size={13} /> Sign out
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function CommandPalette() {
  const open = useUi((state) => state.commandOpen);
  const setOpen = useUi((state) => state.setCommandOpen);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const includeDemo = useUi((state) => state.includeDemo);
  const setIncludeDemo = useUi((state) => state.setIncludeDemo);
  const quality = useUi((state) => state.quality);
  const setQuality = useUi((state) => state.setQuality);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo(
    () => [
      ...NAV.map((item) => ({
        id: `nav-${item.to}`,
        label: item.label,
        hint: "Go to",
        run: () => navigate(item.to),
      })),
      {
        id: "toggle-demo",
        label: includeDemo ? "Exclude demo data from analytics" : "Include demo data in analytics",
        hint: "Data environment",
        run: () => setIncludeDemo(!includeDemo),
      },
      {
        id: "quality",
        label: `Graphics quality: ${quality} → ${quality === "BALANCED" ? "LOW" : quality === "LOW" ? "STATIC" : "BALANCED"}`,
        hint: "Display",
        run: () => setQuality(quality === "BALANCED" ? "LOW" : quality === "LOW" ? "STATIC" : "BALANCED"),
      },
      { id: "landing", label: "Open the introduction page", hint: "Navigate", run: () => navigate("/") },
    ],
    [includeDemo, navigate, quality, setIncludeDemo, setQuality],
  );

  const filtered = actions.filter((action) =>
    `${action.label} ${action.hint}`.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((value) => Math.min(filtered.length - 1, value + 1));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((value) => Math.max(0, value - 1));
      }
      if (event.key === "Enter") {
        const action = filtered[index];
        if (action) {
          action.run();
          setOpen(false);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, filtered, index, setOpen]);

  useEffect(() => setIndex(0), [query]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-void/70 px-4 pt-[12vh] backdrop-blur-[3px]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button className="absolute inset-0" aria-label="Close command palette" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-[560px] border border-line bg-obsidian shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
        <div className="flex items-center gap-2 border-b border-line/70 px-3">
          <Command size={14} className="text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sections and actions"
            aria-label="Command search"
            className="h-11 flex-1 bg-transparent text-[13px] text-mineral placeholder:text-muted/50 focus:outline-none"
          />
          <button onClick={() => setOpen(false)} aria-label="Close" className="text-muted hover:text-mineral">
            <X size={14} />
          </button>
        </div>
        <ul className="max-h-[320px] overflow-y-auto py-1">
          {filtered.map((action, position) => (
            <li key={action.id}>
              <button
                onMouseEnter={() => setIndex(position)}
                onClick={() => {
                  action.run();
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between px-3 py-2 text-left text-[12.5px]",
                  position === index ? "bg-elevated/70 text-mineral" : "text-muted",
                )}
              >
                <span>{action.label}</span>
                <span className="text-[10px] uppercase tracking-[0.1em] text-muted/50">{action.hint}</span>
              </button>
            </li>
          ))}
          {!filtered.length ? <li className="px-3 py-6 text-center text-[11.5px] text-muted">No matching action.</li> : null}
        </ul>
        <div className="flex items-center justify-between border-t border-line/60 px-3 py-1.5 text-[9.5px] text-muted/60">
          <span>↑↓ navigate · ↵ run · esc close</span>
          <span className="mono">OreSentinel</span>
        </div>
      </div>
    </div>
  );
}

export function Shell() {
  const [mobileNav, setMobileNav] = useState(false);
  const location = useLocation();
  const reduceMotion = useUi((state) => state.reduceMotion);
  const sidebarCollapsed = useUi((state) => state.sidebarCollapsed);
  const toggleSidebar = useUi((state) => state.toggleSidebar);
  const setCommandOpen = useUi((state) => state.setCommandOpen);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setCommandOpen, toggleSidebar]);

  useEffect(() => {
    setMobileNav(false);
  }, [location.pathname]);

  return (
    <div className={cn("flex h-screen overflow-hidden bg-void", reduceMotion && "reduce-motion")}>
      <Rail />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileNav(true)} />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 overflow-y-auto">
            <div className="hidden border-b border-line/50 px-3 py-1 md:block">
              <button
                onClick={toggleSidebar}
                className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted/60 hover:text-mineral"
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
                {sidebarCollapsed ? "Show context" : "Hide context"}
              </button>
            </div>
            <div key={location.pathname} className="fade-in min-h-full">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      {mobileNav ? (
        <div className="fixed inset-0 z-[75] flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="absolute inset-0 bg-void/70" aria-label="Close navigation" onClick={() => setMobileNav(false)} />
          <div className="relative flex h-full w-[280px] flex-col border-r border-line bg-obsidian">
            <div className="flex items-center justify-between border-b border-line/60 px-4 py-3">
              <span className="text-[12px] font-semibold tracking-[0.18em]">ORESENTINEL</span>
              <IconButton label="Close navigation" onClick={() => setMobileNav(false)}>
                <X size={15} />
              </IconButton>
            </div>
            <Sidebar onNavigate={() => setMobileNav(false)} />
          </div>
        </div>
      ) : null}
      <CommandPalette />
    </div>
  );
}
