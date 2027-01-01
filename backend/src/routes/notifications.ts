import "server-only";
import { markReadContract } from "@shared/contracts/notification";
import { defineRoute } from "@backend/core/define-route";
import { getNotifications } from "@backend/services/notifications/list";
import { markRead } from "@backend/services/notifications/mark-read";

const owner = { access: "signed_in", role: "admin" } as const;

export const listNotificationsRoute = defineRoute(owner, (ctx) => getNotifications(ctx));
export const markReadRoute = defineRoute({ ...owner, body: markReadContract }, (ctx) => markRead(ctx, ctx.body.ids));
