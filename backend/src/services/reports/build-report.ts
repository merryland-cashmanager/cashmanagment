import "server-only";
import { REPORT_MAX_DETAIL_ROWS } from "@shared/utils/report-options";
import type { ReportConfiguration, ReportGenerationResult } from "@shared/types/report";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { invalidInput } from "@backend/core/errors";
import { readSnapshot } from "@backend/db/transaction";
import { buildFinancialReportData } from "@backend/domain/report/build-report";
import { validateReportConfigurationPure } from "@backend/domain/report/validate";
import { listCategories, listDepartments } from "@backend/queries/category";
import { listUsers } from "@backend/queries/staff";
import { listEntrySources } from "@backend/queries/transaction";
import type { ActionContext } from "@backend/types/context";
import { readReportLedger } from "./read-report-ledger";
import { toSourceEntry } from "./source-entry";

/** One report from one unchanging view of the books, so no save can land halfway through it. */
export function buildReport({ db, clock, actor }: ActionContext, configuration: ReportConfiguration): Promise<ReportGenerationResult> {
  const now = clock();
  const today = getCurrentBusinessDateIST(now);
  return readSnapshot(db, async (tx) => {
    const departments = await listDepartments(tx);
    const categories = await listCategories(tx);
    const users = await listUsers(tx);
    const checked = validateReportConfigurationPure({
      config: configuration,
      currentBusinessDate: today,
      categories,
      users,
      transactions: (await listEntrySources(tx)).map(toSourceEntry),
    });
    if (!checked.ok) throw invalidInput(checked.message ?? "Invalid report configuration.");
    const result = buildFinancialReportData({
      ledger: await readReportLedger(tx, { fromDate: checked.resolvedFromDate!, toDate: checked.resolvedToDate! }),
      configuration,
      currentBusinessDate: today,
      generatedByAdmin: { id: actor.id, name: actor.name },
      departments,
      categories,
      users,
      generatedAt: now.toISOString(),
    });
    const rows = result.report.totalDetailRowsCount;
    if (rows > REPORT_MAX_DETAIL_ROWS) {
      throw invalidInput(`This report has ${rows.toLocaleString("en-IN")} detail rows. Choose fewer days, add a filter, or switch to Summary Only.`);
    }
    return result;
  });
}
