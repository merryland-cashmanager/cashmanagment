import "server-only";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import type { Transaction } from "@backend/db/client";
import { listOpenDays } from "@backend/queries/closing";
import { lockCounter } from "@backend/queries/counter";
import { deleteOldRequests } from "@backend/queries/idempotency";
import { insertNotification } from "@backend/queries/notification";
import { deleteUnusedReceipts } from "@backend/queries/receipt";
import { deleteEndedSessions } from "@backend/queries/session";
import { deleteOldAttempts } from "@backend/queries/sign-in-attempt";
import type { Runtime } from "@backend/core/runtime";

const DAY = 86_400_000;
const UNUSED_PHOTO_DAYS = 1;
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
        title: `Overdue Closing · ${date}`,
        message: `Daily closing for ${date} was not submitted (expected ${formatINR(day.expectedPaise)}).`,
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
export async function runDailyJob({ db, clock, storage }: Runtime) {
  const now = clock();
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  const done = await db.transaction(async (tx) => {
    // The counter lock keeps an expense from taking a photo while it is being removed.
    await lockCounter(tx);
    return {
      overdueAlerts: await raiseOverdueAlerts(tx, now),
      photos: await deleteUnusedReceipts(tx, before(UNUSED_PHOTO_DAYS)),
      sessionsRemoved: await deleteEndedSessions(tx, before(RECORD_DAYS)),
      keysRemoved: await deleteOldRequests(tx, before(RECORD_DAYS)),
      attemptsRemoved: await deleteOldAttempts(tx, before(RECORD_DAYS)),
    };
  });
  const { photos, ...counts } = done;
  // Records first, then files: a leftover file is harmless, a record without its file is not.
  for (const key of photos) {
    await storage.remove(key).catch(() => console.error(JSON.stringify({ message: "receipt_file_left_behind" })));
  }
  return { ...counts, receiptsRemoved: photos.length };
}
