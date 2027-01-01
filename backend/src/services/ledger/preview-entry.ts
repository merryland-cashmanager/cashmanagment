import "server-only";
import type { PreviewEntryRequest } from "@shared/contracts/entry";
import type { EntryPreview } from "@shared/types/entry-preview";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { appError } from "@backend/core/errors";
import { readSnapshot } from "@backend/db/transaction";
import { buildEntryImpact } from "@backend/domain/entry-impact";
import { readCounter } from "@backend/queries/counter";
import type { ActionContext } from "@backend/types/context";
import { readEntryDays, resolveEntryDate, reviewStamp, signedAmount } from "./entry-day";
import { requireCategoryAccess } from "./require-category-access";

/** Shows the owner what an entry would change, without saving anything. */
export function previewEntry({ db, clock, actor }: ActionContext, draft: PreviewEntryRequest): Promise<EntryPreview> {
  const today = getCurrentBusinessDateIST(clock());
  if (draft.openedBusinessDate !== today) throw appError("date_rollover", "The business day changed while this was open. Reload the page and check the date.");
  return readSnapshot(db, async (tx) => {
    await requireCategoryAccess(tx, actor, draft.departmentId, draft.categoryId, draft.type);
    const businessDate = resolveEntryDate(actor, draft, today);
    const days = await readEntryDays(tx, businessDate);
    const { ledgerRevision } = await readCounter(tx);
    return { ...buildEntryImpact(days, businessDate, signedAmount(draft)), revision: reviewStamp(draft, businessDate, ledgerRevision) };
  });
}
