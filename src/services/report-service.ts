import { getCurrentBusinessDateIST } from "@/lib/dates";
import {
  REPORT_PDF_MAX_DETAIL_ROWS,
  REPORT_PRESETS,
  buildFinancialReportData,
  buildReportFilterOptions,
  validateReportConfigurationPure,
  type ReportValidationResult,
} from "@/lib/reports";
import {
  authRepository,
  catalogRepository,
  transactionRepository,
  type AuthRepository,
  type CatalogRepository,
  type TransactionRepository,
} from "@/repositories";
import type {
  ReportBuilderOptions,
  ReportConfiguration,
  ReportData,
  ReportGenerationResult,
  ServiceResult,
  User,
} from "@/types";

export interface ReportServiceDependencies {
  authRepo: AuthRepository;
  catalogRepo: CatalogRepository;
  txRepo: TransactionRepository;
  dateProvider?: () => string;
}

export function createReportService(deps: ReportServiceDependencies) {
  const getBusinessDate = deps.dateProvider ?? getCurrentBusinessDateIST;

  // Keep login provenance out of report metadata, persisted storage and PDF text.
  const issued = new WeakMap<ReportData, { login: string; content: string }>();
  async function resolveAuthorizedAdmin(): Promise<ServiceResult<User & { login: string }>> {
    const session = await deps.authRepo.getSession();
    if (!session) {
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Sign in as Owner / Admin to access financial reports.",
        },
      };
    }
    if (!session.user.active || session.user.role !== "admin") {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message:
            "Owner / Admin access is required to view or export financial reports.",
        },
      };
    }
    return { ok: true, data: { ...session.user, login: JSON.stringify([session.user.id, session.signedInAt, session.sessionVersion]) } };
  }

  return {
    async getReportBuilderOptions(): Promise<
      ServiceResult<ReportBuilderOptions>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const [snapshot, departments, categories, users] = await Promise.all([
          deps.txRepo.getReportLedgerSnapshot(),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
        ]);

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.login !== admin.login) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while loading report options.",
            },
          };
        }

        const filterOptions = buildReportFilterOptions({
          departments,
          categories,
          users,
          transactions: snapshot.transactions,
        });
        const openingDates = Object.keys(snapshot.openingBalanceByDate).sort();

        return {
          ok: true,
          data: {
            currentBusinessDate,
            currentLedgerRevisionId: snapshot.snapshotRevisionId,
            presets: REPORT_PRESETS,
            departments: filterOptions.departments,
            categories: filterOptions.categories,
            staffMembers: filterOptions.staffMembers,
            earliestCoveredDate: openingDates[0] ?? null,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to load report builder options.",
          },
        };
      }
    },

    async validateReportConfiguration(
      config: ReportConfiguration
    ): Promise<ServiceResult<ReportValidationResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const [snapshot, categories, users] = await Promise.all([
          deps.txRepo.getReportLedgerSnapshot(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
        ]);

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.login !== admin.login) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while validating report configuration.",
            },
          };
        }

        const validation = validateReportConfigurationPure({
          config,
          currentBusinessDate,
          categories,
          users,
          transactions: snapshot.transactions,
        });

        if (!validation.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                validation.message ?? "Invalid report configuration.",
            },
          };
        }

        return { ok: true, data: validation };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to validate report configuration.",
          },
        };
      }
    },

    async generateFinancialReport(
      config: ReportConfiguration
    ): Promise<ServiceResult<ReportGenerationResult>> {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const currentBusinessDate = getBusinessDate();
        const [snapshot, departments, categories, users] = await Promise.all([
          deps.txRepo.getReportLedgerSnapshot(),
          deps.catalogRepo.listDepartments(),
          deps.catalogRepo.listCategories(),
          deps.catalogRepo.listUsers(),
        ]);

        const validation = validateReportConfigurationPure({
          config,
          currentBusinessDate,
          categories,
          users,
          transactions: snapshot.transactions,
        });
        if (!validation.ok) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message:
                validation.message ?? "Invalid report configuration.",
            },
          };
        }

        const latest = await deps.txRepo.getReportLedgerSnapshot();
        if (latest.snapshotRevisionId !== snapshot.snapshotRevisionId || currentBusinessDate !== getBusinessDate()) {
          return { ok: false, error: { code: "conflict", message: "Report data changed during generation. Please retry." } };
        }
        const result = buildFinancialReportData({
          snapshot,
          configuration: config,
          currentBusinessDate,
          generatedByAdmin: { id: admin.id, name: admin.name },
          departments,
          categories,
          users,
        });

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.login !== admin.login) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session changed while generating financial report.",
            },
          };
        }

        issued.set(result.report, { login: admin.login, content: JSON.stringify(result.report) });
        return { ok: true, data: result };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to generate financial report.",
          },
        };
      }
    },

    async getReportPreviewData(
      config: ReportConfiguration
    ): Promise<ServiceResult<ReportGenerationResult>> {
      return this.generateFinancialReport(config);
    },

    /**
     * Revalidates active Admin authorization, snapshot freshness, IST date, and technical PDF row limit
     * before initiating client-side PDF rendering/download.
     */
    async verifyPdfDownloadAuthorization(
      report: ReportData
    ): Promise<
      ServiceResult<{
        authorizedAdminId: string;
        authorizedAdminName: string;
        snapshotRevisionId: string;
      }>
    > {
      try {
        const authResult = await resolveAuthorizedAdmin();
        if (!authResult.ok) return authResult;
        const admin = authResult.data;

        const preview = issued.get(report);
        if (report.generatedByAdminId !== admin.id || preview?.login !== admin.login ||
            preview.content !== JSON.stringify(report)) {
          return {
            ok: false,
            error: {
              code: "forbidden",
              message:
                "Report preview belongs to a different session. Regenerate the report before downloading PDF.",
            },
          };
        }

        const currentBusinessDate = getBusinessDate();
        if (report.currentBusinessDate !== currentBusinessDate) {
          return {
            ok: false,
            error: {
              code: "date_rollover",
              message:
                "IST business date changed since this preview was generated. Regenerate the report before downloading PDF.",
            },
          };
        }

        const snapshot = await deps.txRepo.getReportLedgerSnapshot();
        if (snapshot.snapshotRevisionId !== report.snapshotRevisionId) {
          return {
            ok: false,
            error: {
              code: "conflict",
              message:
                "Ledger data changed after this preview was generated. Regenerate the preview before downloading PDF.",
            },
          };
        }

        if (report.configuration.selectedSections.length === 0) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: "Cannot generate an empty PDF with no selected sections.",
            },
          };
        }

        if (report.totalDetailRowsCount > REPORT_PDF_MAX_DETAIL_ROWS) {
          return {
            ok: false,
            error: {
              code: "invalid_input",
              message: `This report contains ${report.totalDetailRowsCount} detailed rows, exceeding the provisional ${REPORT_PDF_MAX_DETAIL_ROWS}-row client PDF limit. Narrow the date range, apply filters, or switch to Summary Only.`,
            },
          };
        }

        const confirmed = await resolveAuthorizedAdmin();
        if (!confirmed.ok || confirmed.data.login !== admin.login) {
          return {
            ok: false,
            error: {
              code: "unauthenticated",
              message: "Session ended before PDF download started.",
            },
          };
        }

        return {
          ok: true,
          data: {
            authorizedAdminId: admin.id,
            authorizedAdminName: admin.name,
            snapshotRevisionId: snapshot.snapshotRevisionId,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message:
              error instanceof Error
                ? error.message
                : "Unable to authorize PDF download.",
          },
        };
      }
    },
  };
}

export const reportService = createReportService({
  authRepo: authRepository,
  catalogRepo: catalogRepository,
  txRepo: transactionRepository,
});
