"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Bell, CalendarCheck2, FileBarChart2, HandCoins, History, Home, Tag, Users } from "lucide-react";
import { AuthGuard } from "@/components/shared/auth-guard";
import { AppShell } from "@/components/layouts/app-shell";
import { OpeningCashView } from "@/features/setup/opening-cash-view";
import { useLiveData } from "@/hooks/use-live-data";
import { notificationService } from "@/services";

const MAIN = [
  { label: "Home", href: "/admin", icon: Home },
  { label: "History", href: "/admin/history", icon: History },
  { label: "Reports", href: "/admin/reports", icon: FileBarChart2 },
  { label: "Staff", href: "/admin/staff", icon: Users },
  { label: "Categories", href: "/admin/settings", icon: Tag },
];
const MORE = [
  { label: "Cash In", href: "/admin/cash-in", icon: ArrowDownLeft },
  { label: "Expense", href: "/admin/expense", icon: ArrowUpRight },
  { label: "Cash Handover", href: "/admin/handover", icon: HandCoins },
  { label: "Daily Closing", href: "/admin/closing", icon: CalendarCheck2 },
];

function AdminPages({ children }: { children: React.ReactNode }) {
  const { data, errorCode } = useLiveData("revision", () => notificationService.getRevision());
  const unread = data?.unreadCount ?? 0;
  return (
    <AppShell
      main={MAIN}
      more={MORE}
      barSize={4}
      actions={
        <Link
          href="/admin/notifications"
          aria-label={`Notifications, ${unread} unread`}
          className="relative inline-flex size-11 items-center justify-center rounded-full border border-white/60 bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)] transition-[box-shadow,color] duration-150 hover:text-[var(--foreground)] active:shadow-[var(--shadow-pressed)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 ? (
            <span aria-hidden="true" className="tabular-nums-inr absolute top-0.5 right-0 inline-flex min-w-5 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--destructive)] px-1 py-0.5 text-xs leading-none font-semibold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Link>
      }
    >
      {errorCode === "setup_required" ? <OpeningCashView /> : children}
    </AppShell>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRole="admin">
      <AdminPages>{children}</AdminPages>
    </AuthGuard>
  );
}
