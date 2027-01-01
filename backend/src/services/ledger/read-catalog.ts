import "server-only";
import type { Transaction } from "@backend/db/client";
import { listCategories, listDepartments, listPermissions } from "@backend/queries/category";
import { readCounter } from "@backend/queries/counter";
import { countEntriesByCategory, countEntriesByUser, listUsers } from "@backend/queries/staff";
import type { CatalogSnapshot } from "@backend/types/catalog";

export async function readCatalog(tx: Transaction): Promise<CatalogSnapshot> {
  const { catalogRevision } = await readCounter(tx);
  return {
    catalogRevision,
    departments: await listDepartments(tx),
    categories: await listCategories(tx),
    users: await listUsers(tx),
    permissions: await listPermissions(tx),
    entriesByUser: await countEntriesByUser(tx),
    entriesByCategory: await countEntriesByCategory(tx),
  };
}
