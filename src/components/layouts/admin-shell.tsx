"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck2,
  FileBarChart2,
  HandCoins,
  History,
  Home,
  LogOut,
  Menu,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { AuthGuard } from "@/components/shared/auth-guard";
import { ResponsiveContainer } from "@/components/shared/responsive-container";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "@/stores";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { formatBusinessDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { notificationService } from "@/services";
import {
  DEMO_LEDGER_EVENT,
  DEMO_LEDGER_STORAGE_KEY,
  useSessionStore,
} from "@/stores";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_ADMIN_NAV: readonly NavItem[] = [
  { label: "Home", href: "/admin", icon: Home },
  { label: "History", href: "/admin/history", icon: History },
  { label: "Reports", href: "/admin/reports", icon: FileBarChart2 },
  { label: "Staff", href: "/admin/staff", icon: Users },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

const SECONDARY_ADMIN_NAV: readonly NavItem[] = [
  { label: "Cash In", href: "/admin/cash-in", icon: HandCoins },
  { label: "Expense", href: "/admin/expense", icon: HandCoins },
  { label: "Cash Handover", href: "/admin/handover", icon: HandCoins },
  { label: "Daily Closing", href: "/admin/closing", icon: CalendarCheck2 },
  { label: "Notifications", href: "/admin/notifications", icon: Bell },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNavLink({
  item,
  active,
  badgeCount,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  badgeCount?: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5 text-sm transition-[box-shadow,color,background-color] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        active
          ? "bg-[#287653]/10 font-semibold text-[var(--primary)] shadow-[var(--shadow-selected)] border border-[var(--primary)]/25"
          : "font-medium text-[var(--foreground-secondary)] hover:bg-white/40 hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised-sm)]"
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        <Icon
          className={cn(
            "size-4.5 shrink-0",
            active
              ? "text-[var(--primary)]"
              : "text-[var(--foreground-secondary)]"
          )}
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
      </span>
      {typeof badgeCount === "number" && badgeCount > 0 ? (
        <span className="tabular-nums-inr inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--destructive)] px-1.5 py-0.5 text-[10px] font-bold text-white">
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      ) : null}
    </Link>
  );
}

function AdminShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [unreadState, setUnreadState] = React.useState<{
    userId: string;
    count: number;
  } | null>(null);

  const session = useSessionStore((state) => state.session);
  const signOut = useSessionStore((state) => state.signOut);

  const istBusinessDate = useIstBusinessDate();
  const businessDate = formatBusinessDate(istBusinessDate);
  const user = session?.user;
  const adminUserId = user?.role === "admin" && user.active ? user.id : null;

  React.useEffect(() => {
    if (!adminUserId) return;
    let cancelled = false;
    const expectedUserId = adminUserId;

    void notificationService.getAdminUnreadCount().then((result) => {
      if (cancelled) return;
      if (useSessionStore.getState().session?.user.id !== expectedUserId) {
        return;
      }
      if (result.ok) {
        setUnreadState({ userId: expectedUserId, count: result.data });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [adminUserId, refreshNonce]);

  React.useEffect(() => {
    function handleLedgerUpdate() {
      setRefreshNonce((n) => n + 1);
    }
    function handleStorageChange(event: StorageEvent) {
      if (event.key === DEMO_LEDGER_STORAGE_KEY || event.key === null) {
        setRefreshNonce((n) => n + 1);
      }
    }

    window.addEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleLedgerUpdate);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const unreadCount =
    adminUserId && unreadState?.userId === adminUserId ? unreadState.count : 0;

  async function handleSignOut() {
    setUnreadState(null);
    if (!(await signOut())) {
      toast({
        title: "Sign out incomplete",
        description: "Browser storage is blocked. Close this profile and restore storage access before retrying.",
        variant: "destructive",
      });
      return;
    }
    toast({
      title: "Signed out",
      description: "You have been signed out of CashTrack.",
    });
    router.replace("/login");
  }

  return (
    <div className="flex min-h-dvh w-full bg-[var(--background)]">
      {/* Desktop Neumorphic Sidebar — Soft Neutral Material */}
      <aside
        aria-label="Admin navigation"
        className="hidden w-64 shrink-0 flex-col bg-[var(--surface)] px-4 py-5 shadow-[4px_0_14px_rgba(184,192,204,0.55)] lg:flex"
      >
        <div className="flex items-center gap-3 px-1.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
            <Wallet className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold tracking-tight text-[var(--foreground)]">
              CashTrack
            </p>
            <p className="truncate text-xs text-[var(--foreground-secondary)]">
              Admin Console
            </p>
          </div>
        </div>

        <Separator className="my-5" />

        <nav className="flex flex-1 flex-col gap-6">
          <div className="space-y-1.5">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Workspace
            </p>
            <div className="space-y-1">
              {PRIMARY_ADMIN_NAV.map((item) => (
                <SidebarNavLink
                  key={item.href}
                  item={item}
                  active={isRouteActive(pathname, item.href)}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Operations
            </p>
            <div className="space-y-1">
              {SECONDARY_ADMIN_NAV.map((item) => (
                <SidebarNavLink
                  key={item.href}
                  item={item}
                  badgeCount={
                    item.href === "/admin/notifications"
                      ? unreadCount
                      : undefined
                  }
                  active={isRouteActive(pathname, item.href)}
                />
              ))}
            </div>
          </div>
        </nav>

        <div className="mt-4 rounded-[14px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
          <p className="text-xs font-medium text-[var(--foreground)]">
            Shared Counter Mode
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
            Frontend demo shell · IST {businessDate}
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Header */}
        <header className="sticky top-0 z-30 bg-[var(--background)]/95 px-4 py-3 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 rounded-[16px] border border-white/55 bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-raised-sm)]">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Mobile Drawer Trigger */}
              <div className="lg:hidden">
                <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
                  <SheetTrigger asChild>
                    <IconButton
                      shape="square"
                      size="default"
                      aria-label="Open admin menu"
                    >
                      <Menu aria-hidden="true" />
                    </IconButton>
                  </SheetTrigger>
                  <SheetContent side="left">
                    <SheetHeader>
                      <SheetTitle>CashTrack Admin</SheetTitle>
                      <SheetDescription>
                        Shared counter navigation · IST {businessDate}
                      </SheetDescription>
                    </SheetHeader>
                    <Separator className="my-4" />
                    <nav
                      aria-label="Mobile admin drawer navigation"
                      className="flex flex-1 flex-col gap-5 overflow-y-auto"
                    >
                      <div className="space-y-1">
                        {PRIMARY_ADMIN_NAV.map((item) => (
                          <SidebarNavLink
                            key={item.href}
                            item={item}
                            active={isRouteActive(pathname, item.href)}
                            onNavigate={() => setDrawerOpen(false)}
                          />
                        ))}
                      </div>
                      <Separator />
                      <div className="space-y-1">
                        {SECONDARY_ADMIN_NAV.map((item) => (
                          <SidebarNavLink
                            key={item.href}
                            item={item}
                            badgeCount={
                              item.href === "/admin/notifications"
                                ? unreadCount
                                : undefined
                            }
                            active={isRouteActive(pathname, item.href)}
                            onNavigate={() => setDrawerOpen(false)}
                          />
                        ))}
                      </div>
                    </nav>
                  </SheetContent>
                </Sheet>
              </div>

              <div className="flex min-w-0 items-center gap-2 lg:hidden">
                <div className="flex size-8 items-center justify-center rounded-[10px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
                  <Wallet className="size-4" aria-hidden="true" />
                </div>
                <span className="truncate text-sm font-semibold text-[var(--foreground)]">
                  CashTrack
                </span>
              </div>

              <div className="hidden items-center gap-2.5 lg:flex">
                <StatusBadge status="demo" label={`IST · ${businessDate}`} />
                <span className="text-xs text-[var(--foreground-secondary)]">
                  Owner / Admin Workspace
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <Link
                href="/admin/notifications"
                data-testid="admin-notification-bell"
                aria-label={
                  unreadCount > 0
                    ? `Open notifications (${unreadCount} unread)`
                    : "Open notifications (0 unread)"
                }
                className={cn(
                  "relative inline-flex size-11 items-center justify-center rounded-full border border-white/60 transition-[box-shadow,color] duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                  isRouteActive(pathname, "/admin/notifications")
                    ? "bg-[#287653]/10 text-[var(--primary)] shadow-[var(--shadow-selected)] border-[var(--primary)]/35"
                    : "bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)] hover:text-[var(--foreground)]"
                )}
              >
                <Bell className="size-4.5" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="tabular-nums-inr absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--destructive)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm"
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Open account menu" style={{minWidth:44}}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-white/60 bg-[var(--surface)] p-1 sm:pr-3 shadow-[var(--shadow-raised-sm)] transition-shadow hover:shadow-[var(--shadow-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    <Avatar className="size-8">
                      <AvatarFallback>
                        {user?.avatarInitials ?? "AD"}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden text-left sm:block">
                      <span className="block text-xs font-semibold leading-tight text-[var(--foreground)]">
                        {user?.name ?? "Admin"}
                      </span>
                      <span className="block text-[11px] leading-tight text-[var(--muted-foreground)]">
                        Owner / Admin
                      </span>
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <span className="block font-semibold text-[var(--foreground)]">
                      {user?.name ?? "Admin"}
                    </span>
                    <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">
                      Owner / Admin (@{user?.username ?? "admin"})
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/admin/settings">
                      <Settings className="size-4" aria-hidden="true" />
                      <span>Settings</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => void handleSignOut()}
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    <span>Sign out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 pt-2 pb-24 lg:pb-10">
          <ResponsiveContainer maxWidth="xl">{children}</ResponsiveContainer>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile admin navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-white/60 bg-[var(--surface)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(184,192,204,0.55)] lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
            {PRIMARY_ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[12px] px-1 py-1 text-[11px] transition-[box-shadow,color] duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    active
                      ? "bg-[#287653]/10 font-semibold text-[var(--primary)] shadow-[var(--shadow-selected)] border border-[var(--primary)]/25"
                      : "font-medium text-[var(--foreground-secondary)] hover:text-[var(--foreground)]"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRole="admin">
      <AdminShellContent>{children}</AdminShellContent>
    </AuthGuard>
  );
}
