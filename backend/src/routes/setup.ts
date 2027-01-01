import "server-only";
import { openingCashContract } from "@shared/contracts/setup";
import { defineRoute } from "@backend/core/define-route";
import { setOpeningCash } from "@backend/services/setup/set-opening-cash";

export const setOpeningCashRoute = defineRoute({ access: "signed_in", role: "admin", body: openingCashContract }, (ctx) => setOpeningCash(ctx, ctx.body));
