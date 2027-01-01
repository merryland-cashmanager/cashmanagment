import "server-only";
import { appError } from "@backend/core/errors";
import { writeTransaction } from "@backend/db/transaction";
import { bumpCatalogRevision } from "@backend/queries/counter";
import type { ActionContext, WriteContext } from "@backend/types/context";
import { beginWrite } from "./begin-write";

/** Return this from a catalog write when nothing needed saving. */
export const UNCHANGED = Symbol("unchanged");

/**
 * The one way to change staff or categories. It takes the same lock as a cash save, so access can't change in the
 * middle of one. `expectedRevision` is what the owner was looking at.
 */
export function runCatalogWrite(
  ctx: ActionContext,
  expectedRevision: number | undefined,
  change: (write: WriteContext) => Promise<void | typeof UNCHANGED>,
): Promise<void> {
  return writeTransaction(ctx.db, async (tx) => {
    const { write, counter } = await beginWrite(ctx, tx);
    if (expectedRevision !== undefined && expectedRevision !== counter.catalogRevision) {
      throw appError("stale_revision", "Staff or categories changed since you opened this. Close this and open it again.");
    }
    if ((await change(write)) !== UNCHANGED) await bumpCatalogRevision(tx);
  });
}
