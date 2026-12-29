import "server-only";
import type { SubmitCountRequest } from "@shared/contracts/closing";
import type { ClosingSubmissionResult } from "@shared/types/closing";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { appError, invalidInput } from "@backend/core/errors";
import { withDay } from "@backend/domain/balance";
import { getLifecycle } from "@backend/domain/closing-stage";
import { writeAudit } from "@backend/queries/audit";
import { ensureDay, insertSubmission, listOpenDays, readCarryForward } from "@backend/queries/closing";
import { findClosingByDate } from "@backend/queries/closing-record";
import { insertNotification } from "@backend/queries/notification";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext, Actor, WriteContext } from "@backend/types/context";
import type { DayBalance } from "@backend/types/ledger";
import { loadClosing } from "./load-closing";

function resolveCountDate(actor: Actor, target: string | undefined, today: string): string {
  const date = target ?? today;
  if (date > today) throw invalidInput("Choose a business date up to today.");
  if (actor.role === "staff" && date !== today) throw appError("forbidden", "Staff can only submit the count for today.");
  return date;
}

function describeDifference(differencePaise: number): string {
  if (differencePaise === 0) return "Exact match";
  return `${differencePaise < 0 ? "Shortage" : "Excess"} ${formatINR(Math.abs(differencePaise))}`;
}

/** Saves the count, stops new entries for the day, and tells the owner. */
export function submitCount(ctx: ActionContext, input: SubmitCountRequest, idempotencyKey: string | null): Promise<ClosingSubmissionResult> {
  const { countedPaise, remarks, targetBusinessDate } = input;
  return runLedgerWrite(ctx, {
    action: "submit_count",
    idempotencyKey,
    payload: { countedPaise, remarks, targetBusinessDate },
    openedBusinessDate: input.openedBusinessDate,
    write: async (write) => {
      const { tx, actor, today } = write;
      const date = resolveCountDate(actor, targetBusinessDate, today);
      const days = withDay(await listOpenDays(tx), await readCarryForward(tx), date);
      const day = days.find((item) => item.businessDate === date) as DayBalance;
      const existing = await findClosingByDate(tx, date);
      if (getLifecycle(existing, day) === "submitted") {
        throw appError("conflict", "The cash for this day was already counted and is waiting for the owner.");
      }
      if (day.expectedPaise !== input.reviewedExpectedPaise) {
        throw appError("conflict", `The expected cash is now ${formatINR(day.expectedPaise)}. Review it before submitting.`);
      }
      if (countedPaise !== day.expectedPaise && !remarks) throw invalidInput("Explain the cash difference in remarks before submitting.");
      await ensureDay(tx, date);
      const closing = existing ?? (await findClosingByDate(tx, date));
      if (!closing) throw new Error("The day was not created.");
      const revisionNumber = (existing?.submissions.length ?? 0) + 1;
      await insertSubmission(tx, {
        closingId: closing.id, revisionNumber, submittedById: actor.id, submittedByName: actor.name, submittedByRole: actor.role,
        submittedAt: write.now, day, countedPaise, remarks,
      });
      await reportCount(write, { closingId: closing.id, revisionNumber, day, countedPaise, remarks });
      return { resultId: closing.id };
    },
    load: async (tx, closingId) => ({ ...(await loadClosing(tx, closingId, ctx.actor)), notificationCreated: true }),
  });
}

async function reportCount(
  write: WriteContext,
  count: { closingId: string; revisionNumber: number; day: DayBalance; countedPaise: number; remarks: string | undefined },
): Promise<void> {
  const { closingId, revisionNumber, day, countedPaise, remarks } = count;
  const { actor } = write;
  const { businessDate, expectedPaise } = day;
  const differencePaise = countedPaise - expectedPaise;
  const isRecount = revisionNumber > 1;
  await insertNotification(write.tx, {
    eventKey: `closing_submitted:${businessDate}:${revisionNumber}`,
    type: "closing_submitted",
    closingId,
    createdAt: write.now,
    details: {
      title: `${isRecount ? "Recount Submitted" : "Daily Closing Submitted"} · ${formatBusinessDate(businessDate)}`,
      message: `${actor.name} submitted physical count ${formatINR(countedPaise)} (${describeDifference(differencePaise)}) against expected ${formatINR(expectedPaise)}.`,
      actorName: actor.name,
      actorUserId: actor.id,
      amountPaise: countedPaise,
      purpose: remarks ?? "Physical cash count awaiting Admin verification",
      businessDate,
      balanceSnapshotAtEventPaise: expectedPaise,
    },
  });
  await writeAudit(write, [
    {
      action: isRecount ? "closing_resubmitted" : "closing_submitted",
      entityType: "closing",
      entityId: closingId,
      entityLabel: businessDate,
      businessDate,
      after: { revisionNumber, countedPaise, expectedPaise, differencePaise },
      reason: remarks,
    },
  ]);
}
