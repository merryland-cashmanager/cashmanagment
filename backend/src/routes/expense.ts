import "server-only";
import { createExpenseContract } from "@shared/contracts/expense";
import { defineRoute } from "@backend/core/define-route";
import { createExpense } from "@backend/services/expense/create-expense";

export const createExpenseRoute = defineRoute({ access: "signed_in", body: createExpenseContract }, (ctx) => createExpense(ctx, ctx.body, ctx.idempotencyKey));
