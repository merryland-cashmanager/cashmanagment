import "server-only";
import type { ReportBuilderOptions } from "@shared/types/report";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { REPORT_PRESETS } from "@shared/utils/report-options";
import { readSnapshot } from "@backend/db/transaction";
import { buildReportFilterOptions } from "@backend/domain/report/filter-options";
import { listCategories, listDepartments } from "@backend/queries/category";
import { readCounter } from "@backend/queries/counter";
import { listUsers } from "@backend/queries/staff";
import { listEntrySources } from "@backend/queries/transaction";
import type { ActionContext } from "@backend/types/context";
import { revisionId } from "./read-report-ledger";
import { toSourceEntry } from "./source-entry";

export function getReportOptions({ db, clock }: ActionContext): Promise<ReportBuilderOptions> {
  const today = getCurrentBusinessDateIST(clock());
  return readSnapshot(db, async (tx) => {
    const counter = await readCounter(tx);
    const options = buildReportFilterOptions({
      departments: await listDepartments(tx),
      categories: await listCategories(tx),
      users: await listUsers(tx),
      transactions: (await listEntrySources(tx)).map(toSourceEntry),
    });
    return {
      currentBusinessDate: today,
      currentLedgerRevisionId: revisionId(counter),
      presets: REPORT_PRESETS,
      departments: options.departments,
      categories: options.categories,
      staffMembers: options.staffMembers,
      earliestCoveredDate: counter.openingBusinessDate,
    };
  });
}
