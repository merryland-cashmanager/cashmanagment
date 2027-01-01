import "server-only";
import type { CategoryManagementWorkspaceData } from "@shared/types/catalog";
import { readSnapshot } from "@backend/db/transaction";
import { buildCategoryWorkspace } from "@backend/domain/directory";
import { readCatalog } from "@backend/services/ledger/read-catalog";
import type { ActionContext } from "@backend/types/context";

export const getCategoryWorkspace = ({ db }: Pick<ActionContext, "db">): Promise<CategoryManagementWorkspaceData> =>
  readSnapshot(db, async (tx) => buildCategoryWorkspace(await readCatalog(tx)));
