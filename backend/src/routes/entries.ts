import "server-only";
import { previewEntryContract } from "@shared/contracts/entry";
import { defineRoute } from "@backend/core/define-route";
import { getEntryOptions } from "@backend/services/ledger/get-entry-options";
import { previewEntry } from "@backend/services/ledger/preview-entry";

const owner = { access: "signed_in", role: "admin" } as const;

export const entryOptionsRoute = defineRoute({ access: "signed_in" }, (ctx) => getEntryOptions(ctx));
export const previewEntryRoute = defineRoute({ ...owner, body: previewEntryContract }, (ctx) => previewEntry(ctx, ctx.body));
