import "server-only";
import type { PreviewCorrectionRequest } from "@shared/contracts/correction";
import type { CorrectionImpactPreview, HistoricalCorrectionImpactPreview } from "@shared/types/correction";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { readSnapshot } from "@backend/db/transaction";
import { findShortDay } from "@backend/domain/balance";
import { getLifecycle } from "@backend/domain/closing-stage";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { findClosingByDate } from "@backend/queries/closing-record";
import { readCounter } from "@backend/queries/counter";
import type { Transaction } from "@backend/db/client";
import { sql } from "drizzle-orm";
import type { ActionContext } from "@backend/types/context";
import { assessCorrection } from "./assess-correction";

const BLOCK_REASON =
  "This day is locked. Correcting it would not change the cash counted that day, so it needs a reviewed policy first. No change can be saved.";

async function laterDays(tx: Transaction, businessDate: string) {
  const { rows } = await tx.execute<{ day: string; status: "open" | "submitted" | "locked" }>(sql`
    select business_date as day, status from daily_closings where business_date > ${businessDate} order by business_date`);
  const of = (status: "open" | "submitted" | "locked") => rows.filter((row) => row.status === status).map((row) => row.day);
  return { open: of("open"), submitted: of("submitted"), locked: of("locked") };
}

export function previewCorrection({ db, clock }: ActionContext, input: PreviewCorrectionRequest): Promise<CorrectionImpactPreview> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const { ledgerRevision } = await readCounter(tx);
    const { original, fields, catalog, days, day, deltas, revision } = await assessCorrection(tx, input.originalTransactionId, input, today, ledgerRevision);
    const closing = await findClosingByDate(tx, original.businessDate);
    const safe = toAdminTransaction(original);
    const delta = deltas.netBalanceDeltaPaise;
    const expected = day?.expectedPaise ?? closing?.locked?.verifiedCountPaise ?? 0;
    const later = findShortDay(days.filter((item) => item.businessDate > original.businessDate), original.businessDate, delta);
    const nextCategory = catalog.categories.find((item) => item.id === fields.categoryId)?.name;
    const categoryName = fields.categoryId === original.categoryId ? safe.categoryName : (nextCategory ?? safe.categoryName);
    const nextAmount = fields.amountPaise ?? 0;

    let historicalImpact: HistoricalCorrectionImpactPreview | null = null;
    if (closing?.locked) {
      const { open, submitted, locked } = await laterDays(tx, original.businessDate);
      historicalImpact = {
        isLockedHistoricalDate: true,
        businessDate: original.businessDate,
        verifiedClosingBalancePaise: closing.locked.verifiedCountPaise,
        existingClosingAdjustmentPaise: closing.locked.adjustmentPaise,
        proposedNetAccountingDeltaPaise: delta,
        verifiedPhysicalCashPreservedPaise: closing.locked.verifiedCountPaise,
        subsequentOpenedDates: open,
        subsequentSubmittedDates: submitted,
        subsequentLockedDates: locked,
        policyBlocked: true,
        policyBlockReason: BLOCK_REASON,
      };
    }

    return {
      reviewRevision: revision,
      downstreamBlockReason: later ? `There isn't enough cash on ${formatBusinessDate(later.businessDate)}.` : undefined,
      originalTransaction: safe,
      kind: input.kind,
      isEligible: true,
      eligibilityBlockReason: null,
      closingStatus: closing?.status ?? "open",
      closingLifecycle: getLifecycle(closing, day ?? undefined),
      ...deltas,
      currentDayExpectedBalancePaise: expected,
      projectedDayBalancePaise: expected + delta,
      negativeBalanceBlocked: expected + delta < 0,
      affectedCategorySummary:
        original.type === "handover"
          ? "Shared Counter (no department category)"
          : input.kind === "reversal_only"
            ? `${safe.categoryName} reduced by ${formatINR(original.amountPaise)}`
            : categoryName === safe.categoryName
              ? `${safe.categoryName}: ${formatINR(original.amountPaise)} → ${formatINR(nextAmount)}`
              : `${safe.categoryName} (-${formatINR(original.amountPaise)}) → ${categoryName} (+${formatINR(nextAmount)})`,
      affectedStaffOrDepartmentSummary:
        original.type === "handover" ? `Admin handover attribution (${safe.sourceReference ?? "Shared Counter"})` : `${safe.actorName} · ${safe.departmentName}`,
      historicalImpact,
    };
  });
}
