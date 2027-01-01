import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { CarryForward, DayBalance, LockedDay } from "../types/ledger";
import { withDay } from "./balance";

/** One day's counter as the screens show it. */
export function buildCounterSnapshot(
  day: Omit<DayBalance, "status">,
  options: { isProvisional: boolean; lastUpdatedAt: string | null },
): SharedCounterSnapshot {
  return {
    businessDate: day.businessDate,
    openingBalancePaise: day.openingPaise,
    totalCashInPaise: day.cashInPaise,
    totalExpensesPaise: day.expensePaise,
    totalHandoversPaise: day.handoverPaise,
    totalSignedAdjustmentsPaise: 0,
    sharedCashBalancePaise: day.expectedPaise,
    lastUpdatedAt: options.lastUpdatedAt,
    isProvisionalOpening: options.isProvisional,
  };
}

/** The counter on one day, whether it is open, submitted, locked or quiet. */
export function counterOn(
  businessDate: string,
  facts: { locked: LockedDay | null | undefined; openDays: DayBalance[]; carry: CarryForward; lastUpdatedAt: string | null },
): SharedCounterSnapshot {
  const { locked, lastUpdatedAt } = facts;
  if (locked) {
    return {
      ...buildCounterSnapshot(locked, { isProvisional: false, lastUpdatedAt }),
      totalSignedAdjustmentsPaise: locked.adjustmentPaise,
      sharedCashBalancePaise: locked.verifiedCountPaise,
    };
  }
  const days = withDay(facts.openDays, facts.carry, businessDate);
  const index = days.findIndex((day) => day.businessDate === businessDate);
  return buildCounterSnapshot(days[index], { isProvisional: index > 0, lastUpdatedAt });
}
