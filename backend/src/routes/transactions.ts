import "server-only";
import { defineRoute } from "@backend/core/define-route";
import { getTransaction } from "@backend/services/ledger/get-transaction";

/** The owner gets the full record, staff the short one. */
export const transactionRoute = defineRoute({ access: "signed_in" }, (ctx) => getTransaction(ctx, ctx.params.id));
