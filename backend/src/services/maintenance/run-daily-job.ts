import "server-only";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import type { Transaction } from "@backend/db/client";
import { listOpenDays } from "@backend/queries/closing";
import { lockCounter } from "@backend/queries/counter";
import { deleteOldRequests } from "@backend/queries/idempotency";
import { insertNotification } from "@backend/queries/notification";
import { deleteEndedSessions } from "@backend/queries/session";
import { deleteOldAttempts } from "@backend/queries/sign-in-attempt";
import type { Runtime } from "@backend/core/runtime";

const DAY = 86_400_000;
const RECORD_DAYS = 90;

/** One alert for each earlier day nobody has counted. */
async function raiseOverdueAlerts(tx: Transaction, now: Date): Promise<number> {
  const today = getCurrentBusinessDateIST(now);
  let raised = 0;
  for (const day of await listOpenDays(tx)) {
    if (day.status !== "open" || day.businessDate >= today) continue;
    const date = formatBusinessDate(day.businessDate);
    const id = await insertNotification(tx, {
      eventKey: `closing_overdue:${day.businessDate}`,
      type: "closing_overdue",
      createdAt: now,
      details: {
        title: `${date} is not closed`,
        message: `Nobody counted the cash. ${formatINR(day.expectedPaise)} should be there.`,
        actorName: "CashTrack",
        amountPaise: day.expectedPaise,
        purpose: "The end-of-day cash count was missed. Count and lock the days oldest first.",
        businessDate: day.businessDate,
        balanceSnapshotAtEventPaise: day.expectedPaise,
      },
    });
    if (id) raised += 1;
  }
  return raised;
}

/** Safe to run any number of times. */
export async function runDailyJob({ db, clock }: Runtime) {
  const now = clock();
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  return db.transaction(async (tx) => {
    await lockCounter(tx);
    return {
      overdueAlerts: await raiseOverdueAlerts(tx, now),
      sessionsRemoved: await deleteEndedSessions(tx, before(RECORD_DAYS)),
      keysRemoved: await deleteOldRequests(tx, before(RECORD_DAYS)),
      attemptsRemoved: await deleteOldAttempts(tx, before(RECORD_DAYS)),
    };
  });
}
