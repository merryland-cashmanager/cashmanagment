import "server-only";
import { reportContract } from "@shared/contracts/report";
import { defineRoute } from "@backend/core/define-route";
import { buildReport } from "@backend/services/reports/build-report";
import { getReportOptions } from "@backend/services/reports/get-options";

const owner = { access: "signed_in", role: "admin" } as const;

export const reportOptionsRoute = defineRoute(owner, (ctx) => getReportOptions(ctx));
export const buildReportRoute = defineRoute({ ...owner, body: reportContract }, (ctx) => buildReport(ctx, ctx.body));
