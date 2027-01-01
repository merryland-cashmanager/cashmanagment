import { authService } from "@/services/auth-service";
import { callApi } from "@/services/http-client";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { REPORT_PDF_MAX_DETAIL_ROWS } from "@shared/utils/report-options";
import type { ReportBuilderOptions, ReportConfiguration, ReportData, ReportGenerationResult } from "@shared/types/report";
import type { ServiceErrorCode, ServiceResult } from "@shared/types/service-result";

const refuse = (code: ServiceErrorCode, message: string): ServiceResult<never> => ({ ok: false, error: { code, message } });

export const reportService = {
  getReportBuilderOptions: () => callApi<ReportBuilderOptions>("GET", "/api/reports/options"),
  getReportPreviewData: (configuration: ReportConfiguration) =>
    callApi<ReportGenerationResult>("POST", "/api/reports", { body: configuration, read: true }),

  /** Checked again just before the PDF is made, so it never shows old or someone else's figures. */
  async verifyPdfDownloadAuthorization(report: ReportData): Promise<ServiceResult<{ authorizedAdminId: string; authorizedAdminName: string; snapshotRevisionId: string }>> {
    const session = await authService.getSession();
    if (!session.ok) return session;
    const admin = session.data?.user;
    if (!admin || admin.role !== "admin") return refuse("unauthenticated", "Sign in as the owner to download the report.");
    if (report.generatedByAdminId !== admin.id) {
      return refuse("forbidden", "This report was made by someone else. Open it again.");
    }
    if (report.currentBusinessDate !== getCurrentBusinessDateIST()) {
      return refuse("date_rollover", "A new day has started. The report is being made again.");
    }
    const revision = await callApi<{ ledgerRevision: number; catalogRevision: number }>("GET", "/api/revision");
    if (!revision.ok) return revision;
    const current = `${revision.data.ledgerRevision}.${revision.data.catalogRevision}`;
    if (current !== report.snapshotRevisionId) {
      return refuse("conflict", "Something was saved since this report was made. It is being made again.");
    }
    if (report.configuration.selectedSections.length === 0) return refuse("invalid_input", "This report is empty.");
    if (report.totalDetailRowsCount > REPORT_PDF_MAX_DETAIL_ROWS) {
      return refuse("invalid_input", `The PDF can list ${REPORT_PDF_MAX_DETAIL_ROWS} entries and this report has ${report.totalDetailRowsCount}. Choose fewer days, or turn off List every entry.`);
    }
    return { ok: true, data: { authorizedAdminId: admin.id, authorizedAdminName: admin.name, snapshotRevisionId: current } };
  },
};
