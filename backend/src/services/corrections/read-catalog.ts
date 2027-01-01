import "server-only";
import type { Transaction } from "@backend/db/client";
import type { CorrectionCatalog } from "@backend/domain/correction-rules";
import { listCategories, listDepartments } from "@backend/queries/category";
import { listUsers } from "@backend/queries/staff";

export async function readCorrectionCatalog(tx: Transaction): Promise<CorrectionCatalog> {
  return { categories: await listCategories(tx), departments: await listDepartments(tx), users: await listUsers(tx) };
}
