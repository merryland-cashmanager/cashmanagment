import "server-only";
import { defineRoute } from "@backend/core/define-route";
import { getStaffDashboard } from "@backend/services/staff-screens/get-dashboard";
import { getStaffToday } from "@backend/services/staff-screens/get-today";

const staff = { access: "signed_in", role: "staff" } as const;

export const staffDashboardRoute = defineRoute(staff, (ctx) => getStaffDashboard(ctx));
export const staffTodayRoute = defineRoute(staff, (ctx) => getStaffToday(ctx));
