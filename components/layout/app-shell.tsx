"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Clock,
  FolderKanban,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palmtree,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  SwatchBook,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CommandPalette } from "@/components/ui/command-palette";
import {
  TimerDock,
  type TimerDockSession,
  type TimerDockSwitchTask,
} from "@/components/ui/timer-dock";
import type { AuthUser } from "@/lib/permissions/can";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { cn } from "@/lib/utils";
import {
  SIDEBAR_COOKIE,
  visibleNav,
  existingRoutesForPalette,
  type NavBadgeKey,
  type NavItem,
} from "@/lib/nav";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Sun,
  FolderKanban,
  CheckSquare,
  CalendarClock,
  ClipboardCheck,
  Users,
  Building2,
  Clock,
  Palmtree,
  Gauge,
  BarChart3,
  Award,
  SwatchBook,
  Settings,
  Bell,
};

function setSidebarCookie(collapsed: boolean) {
  document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"};path=/;max-age=31536000;samesite=lax`;
}

function NavBadge({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  return (
    <span className="ml-auto min-w-[1.25rem] h-5 px-1.5 rounded-full bg-[var(--surface-3)] text-[10px] font-medium tabular-nums text-[var(--text-muted)] grid place-items-center">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function UserMenu({
  userName,
  roleLabel,
  compact,
}: {
  userName: string;
  roleLabel: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initials = userName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-2 rounded-[var(--radius-control)] hover:bg-[var(--surface-2)] text-left w-full min-h-10 px-1.5",
          compact && "justify-center px-0",
        )}
      >
        <span className="grid place-items-center size-8 rounded-full bg-[var(--surface-3)] text-xs font-medium text-[var(--text)] shrink-0" aria-hidden>
          {initials || "?"}
        </span>
        {!compact ? (
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium truncate text-[var(--text)]">
              {userName}
            </span>
            <span className="block text-xs text-[var(--text-muted)] truncate" aria-hidden>
              {roleLabel}
            </span>
          </span>
        ) : (
          <span className="sr-only">{userName}</span>
        )}
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            "anim-popover absolute z-20 mb-1 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-2)] p-1 min-w-[180px]",
            compact ? "right-0 top-full mt-1" : "bottom-full left-0 right-0",
          )}
        >
          <div className="px-2 py-1.5 border-b border-[var(--border)] mb-1">
            <div className="text-sm font-medium truncate">{userName}</div>
            <div className="text-xs text-[var(--text-muted)]">{roleLabel}</div>
          </div>
          <Link
            href="/settings/password"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm text-[var(--text-muted)] no-underline hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <KeyRound className="size-4" strokeWidth={1.5} aria-hidden />
            Change password
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <LogOut className="size-4" strokeWidth={1.5} aria-hidden />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export type ShellNotification = {
  id: string;
  title: string;
  createdLabel: string;
  link: string | null;
  read: boolean;
};

function NotificationBell({
  items = [],
  unreadCount = 0,
}: {
  items?: ShellNotification[];
  unreadCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={
          unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
        }
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="px-2 relative"
      >
        <Bell className="size-4" strokeWidth={1.5} />
        {unreadCount > 0 ? (
          <span
            className="absolute top-1 right-1 size-1.5 rounded-full bg-[var(--accent)]"
            aria-hidden
          />
        ) : null}
      </Button>
      {open ? (
        <div className="anim-popover fixed left-3 right-3 top-[calc(var(--topbar-height)+0.35rem)] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-1.5 z-[var(--z-overlay)] sm:w-80 rounded-[var(--radius-sheet)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-3)] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-sm font-medium">Notifications</div>
            <Link
              href="/notifications"
              className="text-xs text-[var(--accent-text)] no-underline hover:underline"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-2">You’re all caught up</p>
          ) : (
            <ul className="space-y-1 max-h-72 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.link || "/notifications"}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "block rounded-[var(--radius-control)] px-2 py-2 no-underline hover:bg-[var(--surface-2)]",
                      !n.read && "bg-[var(--accent-soft)]/40",
                    )}
                  >
                    <div className="text-sm text-[var(--text)] line-clamp-2">{n.title}</div>
                    <div className="text-[11px] font-mono text-[var(--text-subtle)] mt-0.5">
                      {n.createdLabel}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function NavLink({
  item,
  collapsed,
  badge,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  badge?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const Icon = ICONS[item.icon] ?? LayoutDashboard;
  const active =
    Boolean(item.href) &&
    (pathname === item.href ||
      (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)));

  if (item.soon || !item.href) {
    return (
      <div
        aria-disabled="true"
        title={collapsed ? `${item.label} (Soon)` : undefined}
        className={cn(
          "flex items-center gap-2 h-9 min-h-9 px-2 rounded-[var(--radius-control)] text-sm text-[var(--text-subtle)] opacity-70 cursor-not-allowed",
          collapsed && "justify-center px-0",
        )}
      >
        <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
        {!collapsed ? (
          <>
            <span className="truncate flex-1">{item.label}</span>
            <Pill tone="default" className="h-[18px] text-[10px] px-1.5">
              Soon
            </Pill>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-2 h-9 min-h-9 px-2.5 rounded-[var(--radius-control)] text-sm no-underline transition-[background-color,color] duration-[var(--dur-fast)] ease-[var(--ease-out)]",
        collapsed && "justify-center px-0",
        active
          ? "bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium shadow-[inset_0_0_0_1px_var(--accent-soft-border)]"
          : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]",
      )}
    >
      {active ? (
        <span
          className="absolute left-0.5 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--accent)]"
          aria-hidden
        />
      ) : null}
      <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
      {!collapsed ? (
        <>
          <span className="truncate flex-1">{item.label}</span>
          <NavBadge count={badge} />
        </>
      ) : null}
    </Link>
  );
}

const MOBILE_TAB_LABEL: Record<string, string> = {
  "my-day": "Today",
  tasks: "Tasks",
  timesheets: "Time",
  attendance: "Attend",
  notifications: "Me",
  dashboard: "Home",
  "my-appraisal": "Me",
};

export function AppShell({
  user,
  roleLabel,
  userName,
  children,
  activeTimer,
  switchTasks = [],
  badges = {},
  initialCollapsed = false,
  notifications = [],
}: {
  user: AuthUser;
  roleLabel: string;
  userName: string;
  children: React.ReactNode;
  activeTimer?: TimerDockSession | null;
  switchTasks?: TimerDockSwitchTask[];
  badges?: Partial<Record<NavBadgeKey, number>>;
  initialCollapsed?: boolean;
  notifications?: ShellNotification[];
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const groups = useMemo(() => visibleNav(user), [user]);
  const paletteItems = useMemo(() => existingRoutesForPalette(user), [user]);
  const pathname = usePathname();
  const mobileTabs = useMemo(() => {
    const preferred = [
      "/my-day",
      "/tasks",
      "/timesheets",
      "/attendance",
      "/notifications",
    ];
    const flat = groups.flatMap((g) => g.items).filter((i) => i.href && !i.soon);
    const picked: NavItem[] = [];
    for (const href of preferred) {
      const hit = flat.find((i) => i.href === href);
      if (hit) picked.push(hit);
    }
    for (const item of flat) {
      if (picked.length >= 5) break;
      if (!picked.includes(item)) picked.push(item);
    }
    return picked.slice(0, 5);
  }, [groups]);
  const unreadNotifications = badges.notifications ?? 0;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    const apply = () => {
      if (mq.matches && !document.cookie.includes(`${SIDEBAR_COOKIE}=`)) {
        setCollapsed(true);
      }
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileNavOpen]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((v) => {
      const next = !v;
      setSidebarCookie(next);
      return next;
    });
  }, []);

  return (
    <div
      className={cn(
        "min-h-screen grid transition-[grid-template-columns] duration-[var(--dur-overlay)] ease-[var(--ease-out)]",
        "grid-cols-1",
        collapsed
          ? "md:grid-cols-[var(--sidebar-rail)_1fr]"
          : "md:grid-cols-[var(--sidebar-width)_1fr]",
      )}
    >
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />
      <TimerDock session={activeTimer ?? null} switchTasks={switchTasks} />

      {mobileNavOpen ? (
        <div className="md:hidden fixed inset-0 z-[var(--z-overlay)] flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="anim-backdrop fixed inset-0 bg-[var(--overlay)] backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="anim-fade relative z-10 flex w-[min(85vw,280px)] max-w-full flex-col bg-[var(--surface-1)] border-r border-[var(--border)] shadow-[var(--shadow-3)] p-3.5 h-full"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <Link
                href="/dashboard"
                aria-label="Aarambh Grow Dashboard"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center h-9 no-underline min-w-0"
              >
                <BrandLogo className="h-8 w-auto max-w-[168px]" />
              </Link>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="size-9 grid place-items-center rounded-[var(--radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
              >
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </div>
            <nav className="mt-3 flex-1 overflow-y-auto flex flex-col gap-4" aria-label="Mobile drawer">
              {groups.map((group) => (
                <div key={group.id} className="flex flex-col gap-0.5">
                  <div className="px-2 text-[10px] font-medium uppercase tracking-wide text-[var(--text-subtle)] mb-1">
                    {group.label}
                  </div>
                  {group.items.map((item) => (
                    <NavLink
                      key={item.id}
                      item={item}
                      collapsed={false}
                      badge={item.badgeKey ? badges[item.badgeKey] : undefined}
                      onNavigate={() => setMobileNavOpen(false)}
                    />
                  ))}
                </div>
              ))}
            </nav>
            <div className="border-t border-[var(--border)] pt-3">
              <UserMenu userName={userName} roleLabel={roleLabel} />
            </div>
          </aside>
        </div>
      ) : null}

      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-[var(--border)] bg-[var(--surface-1)] sticky top-0 h-screen shadow-[var(--shadow-1)]",
          collapsed ? "px-1.5 py-3.5" : "p-3.5",
        )}
      >
        <div className={cn("flex items-center gap-2", collapsed ? "justify-center" : "px-1")}>
          <Link
            href="/dashboard"
            aria-label="Aarambh Grow Dashboard"
            className="flex items-center h-10 no-underline min-w-0"
          >
            <BrandLogo
              compact={collapsed}
              className={collapsed ? "h-8 w-8" : "h-9 w-auto max-w-[168px]"}
            />
          </Link>
          {!collapsed ? (
            <button
              type="button"
              aria-label="Collapse sidebar"
              onClick={toggleCollapsed}
              className="ml-auto size-8 grid place-items-center rounded-[var(--radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
            >
              <PanelLeftClose className="size-4" strokeWidth={1.5} />
            </button>
          ) : null}
        </div>
        {collapsed ? (
          <button
            type="button"
            aria-label="Expand sidebar"
            onClick={toggleCollapsed}
            className="mt-2 mx-auto size-8 grid place-items-center rounded-[var(--radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
          >
            <PanelLeftOpen className="size-4" strokeWidth={1.5} />
          </button>
        ) : null}

        <nav className="mt-4 flex-1 overflow-y-auto flex flex-col gap-4" aria-label="Main">
          {groups.map((group) => (
            <div key={group.id} className="flex flex-col gap-0.5">
              {!collapsed ? (
                <div className="px-2 text-[10px] font-medium uppercase tracking-wide text-[var(--text-subtle)] mb-1">
                  {group.label}
                </div>
              ) : null}
              {group.items.map((item) => (
                <NavLink
                  key={item.id}
                  item={item}
                  collapsed={collapsed}
                  badge={item.badgeKey ? badges[item.badgeKey] : undefined}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className={cn("border-t border-[var(--border)] pt-3", collapsed ? "px-0" : "px-1")}>
          <UserMenu userName={userName} roleLabel={roleLabel} compact={collapsed} />
        </div>
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="sticky top-0 z-[var(--z-sticky)] min-h-[var(--topbar-height)] border-b border-[var(--border)] bg-[color-mix(in_oklch,var(--bg)_88%,transparent)] backdrop-blur-md px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-3 py-2">
          <div className="min-w-0 flex-1 flex items-center gap-2 md:block">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
              className="px-2 md:hidden shrink-0"
            >
              <Menu className="size-4" strokeWidth={1.5} />
            </Button>
            <div className="min-w-0 flex-1">
              <Link
                href="/dashboard"
                aria-label="Aarambh Grow Dashboard"
                className="inline-flex md:hidden mb-0.5 no-underline"
              >
                <BrandLogo className="h-6 sm:h-7 w-auto" />
              </Link>
              <Breadcrumbs />
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPaletteOpen(true)}
              className="gap-2 text-[var(--text-muted)] hidden sm:inline-flex"
            >
              <Search className="size-3.5" strokeWidth={1.5} aria-hidden />
              <span className="text-xs">Search</span>
              <kbd
                className="hidden md:inline text-[10px] font-mono text-[var(--text-subtle)] border border-[var(--border)] rounded px-1"
                aria-hidden
              >
                ⌘K
              </kbd>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Open command palette"
              onClick={() => setPaletteOpen(true)}
              className="px-2 sm:hidden"
            >
              <Search className="size-4" strokeWidth={1.5} />
            </Button>
            <NotificationBell items={notifications} unreadCount={unreadNotifications} />
            <ThemeToggle />
            <div className="md:hidden">
              <UserMenu userName={userName} roleLabel={roleLabel} compact />
            </div>
          </div>
        </header>
        <main
          className={cn(
            "p-4 md:p-6 lg:px-8 max-w-[1440px] w-full mx-auto flex flex-col gap-6",
            "pb-28 md:pb-10",
            activeTimer && "md:pb-24",
          )}
        >
          {children}
        </main>
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 min-h-[64px] border-t border-[var(--border)] bg-[var(--surface-1)] grid grid-cols-5 z-[var(--z-dock)] safe-pb"
          aria-label="Mobile"
        >
          {mobileTabs.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            const short =
              MOBILE_TAB_LABEL[item.id] ?? item.label.split(" ")[0] ?? item.label;
            return (
              <Link
                key={item.id}
                href={item.href!}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[11px] no-underline min-h-[44px] px-1",
                  active ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]",
                )}
              >
                <Icon className="size-4" strokeWidth={1.5} aria-hidden />
                <span className="truncate max-w-full">{short}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
