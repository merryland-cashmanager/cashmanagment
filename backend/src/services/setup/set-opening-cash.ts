import "server-only";
import type { OpeningCashRequest } from "@shared/contracts/setup";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { invalidInput } from "@backend/core/errors";
import { newPublicId } from "@backend/core/ids";
import { writeTransaction } from "@backend/db/transaction";
import { writeAudit } from "@backend/queries/audit";
import { insertCounter, insertReferenceData } from "@backend/queries/setup";
import type { ActionContext } from "@backend/types/context";

/** Starts the books. Happens once; the amount can never be changed afterwards. */
export async function setOpeningCash({ db, clock, actor, ip }: ActionContext, opening: OpeningCashRequest): Promise<void> {
  const now = clock();
  const today = getCurrentBusinessDateIST(now);
  if (opening.openingDate > today) throw invalidInput("The first day can't be in the future.");
  await writeTransaction(db, async (tx) => {
    // First, so that a second request waits here and then fails before changing anything.
    const id = await insertCounter(tx, opening);
    await insertReferenceData(tx);
    await writeAudit({ tx, actor, now, today, correlationId: newPublicId(), ip }, [
      {
        action: "opening_cash_set", entityType: "cash_counter", entityId: id, businessDate: opening.openingDate,
        after: { openingBusinessDate: opening.openingDate, openingBalancePaise: opening.amountPaise },
      },
    ]);
  });
}
