import "server-only";
import { defineRoute } from "@backend/core/define-route";
import { getRevision } from "@backend/services/revision/get-revision";

/** Polled by open pages, so it isn't activity and must not keep a session alive. */
export const revisionRoute = defineRoute({ access: "signed_in", touchesSession: false }, (ctx) => getRevision(ctx));
