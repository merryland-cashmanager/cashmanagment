import type { AdminOperationalStatusSnapshot, ClosingLifecycleStage, OperationalAlert, OperationalStatusSnapshot } from "@shared/types/closing";
import { addDaysToBusinessDate, formatBusinessDate } from "@shared/utils/dates";
import type { ClosingRecord } from "../types/closing";
import type { DayBalance } from "../types/ledger";
import { getLifecycle, isCountStale, STALE_REASON } from "./closing-stage";

/** Everything the screens need to know about which days are open, counted or locked. */
export interface DayState {
  today: string;
  /** Every day that isn't locked, oldest first, with today added if nothing has happened yet. */
  days: readonly DayBalance[];
  /** Records of the days that aren't locked, plus today's and yesterday's. */
  closings: readonly ClosingRecord[];
}

const SUMMARY: Record<ClosingLifecycleStage, string> = {
  open: "Counter open for today's entries.",
  submitted: "Submitted count awaiting Admin verification.",
  recount_required: "Recount requested by Admin.",
  locked: "Verified and locked for today.",
};

function closingAlert(stage: ClosingLifecycleStage, today: string, recountReason: string | null): OperationalAlert {
  const day = formatBusinessDate(today);
  switch (stage) {
    case "open":
      return { id: `alert_closing_pending_${today}`, severity: "info", title: "Daily closing pending", message: `Counter reconciliation for ${day} is open. Submit physical cash count at end of day.` };
    case "recount_required":
      return {
        id: `alert_closing_recount_${today}`, severity: "warning", title: "Physical cash recount requested",
        message: recountReason ? `Admin requested a recount: ${recountReason}` : "A fresh physical cash count is needed for today's closing.",
      };
    case "submitted":
      return { id: `alert_closing_submitted_${today}`, severity: "warning", title: "Closing awaiting Admin verification", message: "Today's physical cash count has been submitted and is awaiting Admin verification and lock." };
    case "locked":
      return { id: `alert_closing_locked_${today}`, severity: "info", title: "Current business day closed", message: `Daily closing for ${day} has been verified and locked by Admin.` };
  }
}

export const closingOn = (state: DayState, businessDate: string) => state.closings.find((closing) => closing.businessDate === businessDate) ?? null;
export const earlierOpenDays = (state: DayState, businessDate: string) => state.days.filter((day) => day.businessDate < businessDate);

/** Safe for staff: nothing here names another person or shows earlier days' entries. */
export function buildOperationalStatus(state: DayState): OperationalStatusSnapshot {
  const { today } = state;
  const closing = closingOn(state, today);
  const day = state.days.find((item) => item.businessDate === today);
  const stage = getLifecycle(closing, day);
  const isStale = isCountStale(closing, day);
  const recountReason = closing?.submissions.at(-1)?.recount?.reason ?? null;
  const [oldest] = earlierOpenDays(state, today);
  const alerts: OperationalAlert[] = [];
  if (oldest) {
    alerts.push({
      id: `alert_prev_unresolved_${oldest.businessDate}`, severity: "warning", title: "Provisional opening balance",
      message: `Previous business day (${formatBusinessDate(oldest.businessDate)}) closing is pending Admin verification. Today's opening balance is provisional.`,
    });
  }
  if (isStale) alerts.push({ id: `alert_closing_stale_${today}`, severity: "warning", title: "Submitted count out of date", message: STALE_REASON });
  alerts.push(closingAlert(stage, today, recountReason));
  return {
    businessDate: today,
    closingStatus: closing?.status ?? "open",
    closingLifecycle: stage,
    recountReason,
    isSubmittedStale: isStale,
    staleReason: isStale ? STALE_REASON : null,
    negativeExpectedBalance: false,
    previousDayBusinessDate: addDaysToBusinessDate(today, -1),
    previousDayUnresolved: Boolean(oldest),
    isProvisionalOpening: Boolean(oldest),
    statusSummary: SUMMARY[stage],
    safeAlerts: alerts,
  };
}

export function buildAdminOperationalStatus(state: DayState, pendingCorrectionCount: number): AdminOperationalStatusSnapshot {
  const base = buildOperationalStatus(state);
  const closing = closingOn(state, state.today);
  const latest = closing?.submissions.at(-1);
  const yesterday = base.previousDayBusinessDate;
  const previous = closingOn(state, yesterday);
  const outstanding = earlierOpenDays(state, state.today).map((day) => day.businessDate);
  return {
    ...base,
    previousDayExpectedPaise: previous?.locked?.expectedPaise ?? state.days.find((day) => day.businessDate === yesterday)?.expectedPaise ?? null,
    previousDayCountedPaise: previous?.submissions.at(-1)?.countedPaise ?? null,
    todaySubmittedByName: latest?.submittedByName ?? null,
    todaySubmittedAt: latest?.submittedAt ?? null,
    todayVerifiedByName: closing?.locked?.verifiedByName ?? null,
    todayVerifiedAt: closing?.locked?.verifiedAt ?? null,
    outstandingClosingCount: outstanding.length,
    outstandingClosingDates: outstanding,
    pendingCorrectionCount,
  };
}
