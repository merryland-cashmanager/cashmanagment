"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarCheck2,
  Clock3,
  Home,
  LogOut,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import { AuthGuard } from "@/components/shared/auth-guard";
import { ResponsiveContainer } from "@/components/shared/responsive-container";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { catalogService } from "@/services";
import { toast, useSessionStore } from "@/stores";
import type { Department } from "@/types";

interface StaffNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STAFF_NAV: readonly StaffNavItem[] = [
  { label: "Home", href: "/staff", icon: Home },
  { label: "Today", href: "/staff/today", icon: Clock3 },
  { label: "Closing", href: "/staff/closing", icon: CalendarCheck2 },
  { label: "Profile", href: "/staff/profile", icon: UserIcon },
];

function isStaffRouteActive(pathname: string, href: string): boolean {
  if (href === "/staff") {
    return pathname === "/staff";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function StaffShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const session = useSessionStore((state) => state.session);
  const signOut = useSessionStore((state) => state.signOut);

  const [departmentState, setDepartmentState] = React.useState<{
    userId: string;
    department: Department | null;
  } | null>(null);
  const user = session?.user;

  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void catalogService.getDepartmentForUser(user).then((result) => {
      if (!cancelled && result.ok) {
        setDepartmentState({ userId: user.id, department: result.data });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const department =
    user && departmentState?.userId === user.id
      ? departmentState.department
      : null;

  const businessDate = formatBusinessDate(getCurrentBusinessDateIST());

  async function handleSignOut() {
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
    <div className="flex min-h-dvh w-full flex-col bg-[var(--background)]">
      {/* Compact Staff Header */}
      <header className="sticky top-0 z-30 bg-[var(--background)]/95 px-4 py-3 backdrop-blur-xs sm:px-6">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 rounded-[16px] border border-white/55 bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-raised-sm)]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
              <Wallet className="size-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-[var(--foreground)]">
                  CashTrack
                </span>
                <span className="hidden text-xs text-[var(--muted-foreground)] sm:inline">
                  · IST {businessDate}
                </span>
              </div>
              <p className="truncate text-xs font-medium text-[var(--primary)]">
                {department?.name ?? "Assigned Counter"}
              </p>
            </div>
          </div>

          {/* Desktop Horizontal Navigation */}
          <nav
            aria-label="Desktop staff navigation"
            className="hidden items-center gap-1.5 md:flex"
          >
            {STAFF_NAV.map((item) => {
              const Icon = item.icon;
              const active = isStaffRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-[11px] px-3 py-1.5 text-sm transition-[box-shadow,color] duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    active
                      ? "bg-[#287653]/10 font-semibold text-[var(--primary)] shadow-[var(--shadow-selected)] border border-[var(--primary)]/25"
                      : "font-medium text-[var(--foreground-secondary)] hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised-sm)]"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Staff Identity & Profile Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Open staff profile menu" style={{minWidth:44}}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] p-1 sm:pr-3 shadow-[var(--shadow-raised-sm)] transition-shadow hover:shadow-[var(--shadow-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <Avatar className="size-8">
                  <AvatarFallback>
                    {user?.avatarInitials ?? "ST"}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-28 truncate text-xs font-semibold leading-tight text-[var(--foreground)]">
                    {user?.name ?? "Staff"}
                  </span>
                  <span className="block max-w-28 truncate text-[11px] leading-tight text-[var(--muted-foreground)]">
                    {department?.name ?? "Staff"}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <span className="block font-semibold text-[var(--foreground)]">
                  {user?.name ?? "Staff"}
                </span>
                <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">
                  {department?.name ?? "Staff"} (@{user?.username ?? "staff"})
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/staff/profile">
                  <UserIcon className="size-4" aria-hidden="true" />
                  <span>My Profile</span>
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
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-2 pb-24 md:pb-10">
        <ResponsiveContainer maxWidth="lg">
          <div className="mb-3 flex items-center justify-end md:hidden">
            <span className="text-xs font-medium text-[var(--muted-foreground)]">
              IST · {businessDate}
            </span>
          </div>
          {children}
        </ResponsiveContainer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile staff navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/60 bg-[var(--surface)] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(184,192,204,0.55)] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1.5">
          {STAFF_NAV.map((item) => {
            const Icon = item.icon;
            const active = isStaffRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[12px] px-1.5 py-1 text-xs transition-[box-shadow,color] duration-150",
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
  );
}

export function StaffShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRole="staff">
      <StaffShellContent>{children}</StaffShellContent>
    </AuthGuard>
  );
}
