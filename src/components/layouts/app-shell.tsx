"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { KeyRound, LogOut, Menu, Wallet, type LucideIcon } from "lucide-react";
import { ResponsiveContainer } from "@/components/shared/responsive-container";
import {
  Avatar,
  AvatarFallback,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui";
import { ChangePasswordDialog } from "@/features/account/change-password-dialog";
import { useSignOut } from "@/features/account/use-sign-out";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/stores";
import { formatBusinessDate } from "@shared/utils/dates";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Shown as a small count beside the name. */
  count?: number;
}

export interface AppShellProps {
  /** The first one is the home page. */
  main: readonly NavItem[];
  /** In the sidebar on a computer, and behind More on a phone. */
  more?: readonly NavItem[];
  /** How many of `main` fit the phone's bottom bar; the rest go behind More. */
  barSize?: number;
  /** Buttons at the right of the header. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const PRESSED = "focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none";

function Count({ value }: { value: number | undefined }) {
  if (!value) return null;
  return <span className="tabular-nums-inr inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--destructive)] px-1.5 py-0.5 text-xs leading-none font-semibold text-white">{value > 99 ? "99+" : value}</span>;
}

function SideLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-[12px] px-3.5 text-sm transition-[box-shadow,color,background-color] duration-150",
        PRESSED,
        active
          ? "border border-[var(--primary)]/25 bg-[#287653]/10 font-semibold text-[var(--primary)] shadow-[var(--shadow-selected)]"
          : "font-medium text-[var(--foreground-secondary)] hover:bg-white/40 hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised-sm)]"
      )}
    >
      <Icon className="size-4.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      <Count value={item.count} />
    </Link>
  );
}

function AccountMenu() {
  const user = useSessionStore((state) => state.session?.user);
  const signOut = useSignOut();
  const [changing, setChanging] = React.useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Account" className={cn("flex size-11 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.97]", PRESSED)}>
            <Avatar className="size-9">
              <AvatarFallback>{user?.avatarInitials}</AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>
            <span className="block text-sm break-words text-[var(--foreground)]">{user?.name}</span>
            <span className="block font-normal">{user?.username}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11" onSelect={() => setChanging(true)}>
            <KeyRound className="size-4" aria-hidden="true" />
            <span>Change password</span>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" variant="destructive" onSelect={() => void signOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {changing ? <ChangePasswordDialog onClose={() => setChanging(false)} /> : null}
    </>
  );
}

/** Menu, header and bottom bar. They stay in place while the page inside changes. */
export function AppShell({ main, more = [], barSize = main.length, actions, children }: AppShellProps) {
  const pathname = usePathname();
  const businessDate = useIstBusinessDate();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const home = main[0].href;
  const isActive = ({ href }: NavItem) => pathname === href || (href !== home && pathname.startsWith(`${href}/`));
  const bar = main.slice(0, barSize);
  const behindMore = [...more, ...main.slice(barSize)];
  const slots = bar.length + (behindMore.length > 0 ? 1 : 0);
  const activeSlot = bar.findIndex(isActive) >= 0 ? bar.findIndex(isActive) : behindMore.some(isActive) ? bar.length : -1;
  const barItem = (active: boolean) =>
    cn("relative flex min-h-13 flex-col items-center justify-center gap-1 rounded-[14px] text-xs transition-colors duration-150", PRESSED, active ? "font-semibold text-[var(--primary)]" : "font-medium text-[var(--foreground-secondary)]");

  return (
    <div className="flex min-h-dvh w-full bg-[var(--background)]">
      <a href="#page" className="sr-only z-60 rounded-[12px] bg-[var(--popover)] px-4 py-3 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to the page
      </a>
      <aside aria-label="Menu" className="sticky top-0 z-40 hidden h-dvh w-60 shrink-0 flex-col gap-6 overflow-y-auto bg-[var(--surface)] shadow-[4px_0_14px_rgba(184,192,204,0.55)] px-3.5 py-5 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--primary)] text-white shadow-[var(--shadow-primary-raised)]">
            <Wallet className="size-5" aria-hidden="true" />
          </span>
          <span className="text-base font-semibold tracking-tight text-[var(--foreground)]">CashTrack</span>
        </div>
        <nav aria-label="Main" className="space-y-6">
          {[main, more].map((group, index) =>
            group.length > 0 ? (
              <div key={index} className="space-y-1">
                {group.map((item) => (
                  <SideLink key={item.href} item={item} active={isActive(item)} />
                ))}
              </div>
            ) : null
          )}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 bg-[var(--background)]/95 pb-3 backdrop-blur-xs">
          <ResponsiveContainer>
            <div className="flex items-center justify-between gap-3 rounded-[16px] border border-white/55 bg-[var(--surface)] px-3.5 py-2 shadow-[var(--shadow-raised-sm)]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--primary)] text-white shadow-[var(--shadow-primary-raised)] lg:hidden">
                <Wallet className="size-4.5" aria-hidden="true" />
              </span>
              <span className="truncate text-sm font-semibold text-[var(--foreground)] lg:hidden">CashTrack</span>
              <span className="truncate text-sm text-[var(--foreground-secondary)] max-lg:sr-only">{formatBusinessDate(businessDate)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {actions}
              <AccountMenu />
            </div>
            </div>
          </ResponsiveContainer>
        </header>
        <main id="page" className="flex-1 pt-2 pb-28 lg:pt-3 lg:pb-12">
          <ResponsiveContainer>{children}</ResponsiveContainer>
        </main>

        <nav aria-label="Main, phone" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/60 bg-[var(--surface)] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(184,192,204,0.55)] lg:hidden">
          <div className="relative mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${slots}, minmax(0, 1fr))` }}>
            {activeSlot >= 0 ? (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 rounded-[14px] border border-[var(--primary)]/25 bg-[#287653]/10 shadow-[var(--shadow-selected)] transition-transform duration-[280ms] ease-[var(--ease-fluid)]"
                style={{ width: `${100 / slots}%`, transform: `translateX(${activeSlot * 100}%)` }}
              />
            ) : null}
            {bar.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={barItem(active)}>
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
            {behindMore.length > 0 ? (
              <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)} className={cn(barItem(activeSlot === bar.length), "cursor-pointer")}>
                <Menu className="size-5 shrink-0" aria-hidden="true" />
                More
              </button>
            ) : null}
          </div>
        </nav>
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>More</SheetTitle>
              <SheetDescription className="sr-only">Other pages</SheetDescription>
            </SheetHeader>
            <nav aria-label="More" className="mt-4 space-y-1">
              {behindMore.map((item) => (
                <SideLink key={item.href} item={item} active={isActive(item)} onNavigate={() => setMoreOpen(false)} />
              ))}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
