import "server-only";
import { sql } from "drizzle-orm";
import type { AdminCorrectionRequestsResult } from "@shared/types/correction";
import { buildStaffDisplayLabel } from "@shared/utils/access-rules";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { countPendingRequests, selectRequests } from "@backend/queries/correction";
import { selectTransactions } from "@backend/queries/transaction";
import type { ActionContext } from "@backend/types/context";
import { readCorrectionCatalog } from "./read-catalog";
import { toRequestView } from "./to-request-view";

const NEWEST = 500;

export function listCorrectionRequests({ db, clock }: ActionContext): Promise<AdminCorrectionRequestsResult> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const requests = await selectRequests(tx, sql`true`, NEWEST);
    const ids = requests.map((request) => request.transactionId);
    const originals = new Map((await selectTransactions(tx, sql`t.public_id = any(${sql.param(ids)}::uuid[])`)).map((row) => [row.id, row]));
    const { categories, departments, users } = await readCorrectionCatalog(tx);
    return {
      currentBusinessDate: today,
      requests: requests.flatMap((request) => {
        const original = originals.get(request.transactionId);
        return original ? [toRequestView(request, original, categories)] : [];
      }),
      pendingCount: await countPendingRequests(tx),
      staffMembers: users
        .filter((user) => user.role === "staff")
        .map((user) => ({
          id: user.id,
          name: user.name,
          displayLabel: buildStaffDisplayLabel(user.name, departments.find((item) => item.id === user.departmentId)?.code ?? null),
        })),
    };
  });
}
