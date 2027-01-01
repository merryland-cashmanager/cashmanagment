import "server-only";
import type { StaffManagementWorkspaceData } from "@shared/types/catalog";
import { readSnapshot } from "@backend/db/transaction";
import { buildStaffWorkspace } from "@backend/domain/directory";
import { readCatalog } from "@backend/services/ledger/read-catalog";
import type { ActionContext } from "@backend/types/context";

export const getStaffWorkspace = ({ db }: Pick<ActionContext, "db">): Promise<StaffManagementWorkspaceData> =>
  readSnapshot(db, async (tx) => buildStaffWorkspace(await readCatalog(tx)));
