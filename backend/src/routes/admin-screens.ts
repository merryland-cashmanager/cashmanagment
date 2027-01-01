import "server-only";
import { defineRoute } from "@backend/core/define-route";
import { getAdminDashboard } from "@backend/services/admin-screens/get-dashboard";
import { getAdminToday } from "@backend/services/admin-screens/get-today";

const owner = { access: "signed_in", role: "admin" } as const;

export const adminDashboardRoute = defineRoute(owner, (ctx) => getAdminDashboard(ctx));
export const adminTodayRoute = defineRoute(owner, (ctx) => getAdminToday(ctx));
