import "server-only";
import { historyAuditContract, historyClosingsContract, historyTransactionsContract } from "@shared/contracts/history";
import { defineRoute } from "@backend/core/define-route";
import { listHistoryAudit } from "@backend/services/history/list-audit";
import { listHistoryClosings } from "@backend/services/history/list-closings";
import { listHistoryTransactions } from "@backend/services/history/list-transactions";

const owner = { access: "signed_in", role: "admin" } as const;

// POST because the search text must not be in a URL.
export const historyTransactionsRoute = defineRoute({ ...owner, body: historyTransactionsContract }, (ctx) => listHistoryTransactions(ctx, ctx.body));
export const historyAuditRoute = defineRoute({ ...owner, body: historyAuditContract }, (ctx) => listHistoryAudit(ctx, ctx.body));
export const historyClosingsRoute = defineRoute({ ...owner, query: historyClosingsContract }, (ctx) => listHistoryClosings(ctx, ctx.query));
