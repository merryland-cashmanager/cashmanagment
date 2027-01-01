import "server-only";
import type { HistoryTransactionsRequest } from "@shared/contracts/history";
import type { AdminHistoryTransactionsResult } from "@shared/types/history";
import { buildStaffDisplayLabel } from "@shared/utils/access-rules";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { listCategories, listDepartments } from "@backend/queries/category";
import { summariseTransactions, transactionFilter } from "@backend/queries/history";
import { countEntriesByCategory, countEntriesByUser, listUsers } from "@backend/queries/staff";
import { selectTransactions } from "@backend/queries/transaction";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import type { ActionContext } from "@backend/types/context";
import { paginate, resolveRange } from "./resolve-range";

export function listHistoryTransactions({ db, clock }: ActionContext, filters: HistoryTransactionsRequest): Promise<AdminHistoryTransactionsResult> {
  const today = getCurrentBusinessDateIST(clock());
  const range = resolveRange(filters, today);
  const where = transactionFilter(filters, range);
  return readSnapshot(db, async (tx) => {
    const effectiveSummary = await summariseTransactions(tx, where);
    const { page, pageSize, totalPages, offset } = paginate(effectiveSummary.rawAuditCount, filters.page, filters.pageSize);
    const rows = await selectTransactions(tx, where, { limit: pageSize, offset });
    const byCategory = await countEntriesByCategory(tx);
    const byUser = await countEntriesByUser(tx);
    const departments = await listDepartments(tx);
    const codes = new Map(departments.map((department) => [department.id, department.code]));
    return {
      currentBusinessDate: today,
      liveSharedCounter: await readCounterSnapshot(tx, today),
      resolvedFromDate: range.fromDate,
      resolvedToDate: range.toDate,
      departments: departments.filter((department) => department.active),
      // Retired categories and people stay filterable while they have entries.
      categories: (await listCategories(tx)).filter((category) => category.active || byCategory.has(category.id)),
      staffMembers: (await listUsers(tx))
        .filter((user) => user.role === "staff" && (user.active || byUser.has(user.id)))
        .map(({ id, name, departmentId, active }) => ({
          id, name, displayLabel: active ? buildStaffDisplayLabel(name, codes.get(departmentId ?? "") ?? null) : `${name} (Inactive)`,
        })),
      transactions: rows.map(toAdminTransaction),
      totalMatchedCount: effectiveSummary.rawAuditCount,
      page,
      pageSize,
      totalPages,
      effectiveSummary,
    };
  });
}
