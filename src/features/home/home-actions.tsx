import Link from "next/link";
import { CalendarCheck2, ChevronRight, FileEdit, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui";
import type { AdminOperationalStatusSnapshot } from "@shared/types/closing";
import { formatBusinessDate } from "@shared/utils/dates";

interface Action {
  href: string;
  icon: LucideIcon;
  title: string;
  note: string;
}

function actionsOf(status: AdminOperationalStatusSnapshot): Action[] {
  const actions: Action[] = [];
  const waiting = status.pendingCorrectionCount ?? 0;
  const days = status.outstandingClosingDates;
  if (waiting > 0) {
    actions.push({
      href: "/admin/history?tab=corrections",
      icon: FileEdit,
      title: waiting === 1 ? "Answer 1 correction request" : `Answer ${waiting} correction requests`,
      note: "Staff asked you to fix an entry",
    });
  }
  if (days.length > 0) {
    actions.push({
      href: "/admin/closing",
      icon: CalendarCheck2,
      title: days.length === 1 ? `Close ${formatBusinessDate(days[0])}` : `Close ${days.length} earlier days`,
      note: days.length === 1 ? "This day is still open" : `Oldest is ${formatBusinessDate(days[0])}`,
    });
  } else if (status.closingLifecycle === "submitted") {
    actions.push({ href: "/admin/closing", icon: CalendarCheck2, title: "Check and close today", note: `${status.todaySubmittedByName ?? "Staff"} counted the cash` });
  } else if (status.closingLifecycle === "recount_required") {
    actions.push({ href: "/admin/closing", icon: CalendarCheck2, title: "Today must be counted again", note: status.recountReason ?? "The expected cash changed after the count" });
  }
  return actions;
}

/** What is waiting for the owner. Nothing shows when nothing is. */
export function HomeActions({ status }: { status: AdminOperationalStatusSnapshot }) {
  const actions = actionsOf(status);
  if (actions.length === 0) return null;
  return (
    <section aria-label="Waiting for you">
      <Card tone="warning" variant="alert">
        <CardContent className="divide-y divide-[var(--hairline)] p-1.5">
          {actions.map(({ href, icon: Icon, title, note }) => (
            <Link key={title} href={href} className="flex min-h-14 items-center gap-3 rounded-[12px] px-3.5 py-2.5 transition-colors duration-150 hover:bg-white/50 active:bg-white/70">
              <Icon className="size-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--foreground)]">{title}</span>
                <span className="block text-sm break-words text-[var(--foreground-secondary)]">{note}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-[var(--foreground-secondary)]" aria-hidden="true" />
            </Link>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}
