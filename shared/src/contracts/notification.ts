import { z } from "zod";

/** Without ids, everything unread is marked. */
export const markReadContract = z.object({ ids: z.array(z.uuid("Choose a valid alert.")).max(500, "Too many alerts at once.").optional() });
