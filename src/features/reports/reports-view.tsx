"use client";

import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { EmptyState, ErrorState, LoadingState, PageHeader, PageSkeleton } from "@/components/shared";
import { Button, Card, CardContent, ChoiceGroup, Switch } from "@/components/ui";
import { DateFilter, isRangeReady } from "@/features/history/date-filter";
import { Pick } from "@/features/history/pick";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { reportService } from "@/services";
import { toast } from "@/stores";
import type { ReportData, ReportFilterOptionItem, ReportType } from "@shared/types/report";
import { REPORT_PRESETS, buildDefaultReportConfiguration, getReportPresetById, resolveSectionsForPresetAndDetailLevel } from "@shared/utils/report-options";
import { ReportPreviewPanel } from "./components/report-preview-panel";

const named = (items: readonly ReportFilterOptionItem[]) => items.map((item) => ({ id: item.id, name: item.label }));

/** Another report keeps the dates and filters, and starts with or without its entries as usual for its kind. */
function switchReport(current: ReturnType<typeof buildDefaultReportConfiguration>, type: ReportType) {
  const next = buildDefaultReportConfiguration(type);
  return { ...next, dateRange: current.dateRange, filters: { ...current.filters, transactionType: next.filters.transactionType } };
}

export function ReportsView() {
  const [configuration, setConfiguration] = React.useState(() => buildDefaultReportConfiguration());
  const { reportType, filters, detailLevel, dateRange } = configuration;
  const range = { datePreset: dateRange.preset, fromDate: dateRange.fromDate ?? "", toDate: dateRange.toDate ?? "" };
  const ready = isRangeReady(range);
  const [lastReady, setLastReady] = React.useState(configuration);
  if (ready && lastReady !== configuration) setLastReady(configuration);

  const { data: options, error: optionsError, reload: reloadOptions } = useLiveData("report:options", () => reportService.getReportBuilderOptions());
  const { data: result, error, isStale, reload } = useLiveData(`report:${JSON.stringify(lastReady)}`, () => reportService.getReportPreviewData(lastReady), { keepPrevious: true });
  const [downloading, setDownloading] = React.useState(false);

  if (!options) {
    if (!optionsError) return <PageSkeleton kind="reports" label="Loading reports" />;
    return <ErrorState title="Unable to open Reports" description={optionsError} onRetry={() => void reloadOptions()} />;
  }

  const inDepartment = (item: ReportFilterOptionItem) => filters.departmentId === "all" || !item.departmentId || item.departmentId === filters.departmentId || Boolean(item.historicalDepartmentIds?.includes(filters.departmentId));
  const filter = (next: Partial<typeof filters>) => setConfiguration((current) => ({ ...current, filters: { ...current.filters, ...next } }));
  const showsEntries = detailLevel !== "summary_only";

  function pickDepartment(departmentId: string) {
    const stays = (items: readonly ReportFilterOptionItem[], id: string) => {
      const item = items.find((option) => option.id === id);
      return departmentId === "all" || !item?.departmentId || item.departmentId === departmentId || item.historicalDepartmentIds?.includes(departmentId);
    };
    filter({
      departmentId,
      categoryId: options && stays(options.categories, filters.categoryId) ? filters.categoryId : "all",
      actorUserId: options && stays(options.staffMembers, filters.actorUserId) ? filters.actorUserId : "all",
    });
  }

  function showEntries(show: boolean) {
    const level = show ? "summary_and_details" : "summary_only";
    setConfiguration((current) => ({ ...current, detailLevel: level, selectedSections: resolveSectionsForPresetAndDetailLevel(current.reportType, level) }));
  }

  async function download(report: ReportData) {
    setDownloading(true);
    try {
      const check = await reportService.verifyPdfDownloadAuthorization(report);
      if (!check.ok) throw new Error(check.error.message);
      // Large, and only needed here.
      const { generateReportPdfBlob, triggerBrowserPdfDownload } = await import("./pdf/generate-report-pdf");
      triggerBrowserPdfDownload(await generateReportPdfBlob(report), report.suggestedFileName);
      toast({ variant: "success", title: "PDF downloaded", description: report.suggestedFileName });
    } catch (problem) {
      toast({ variant: "destructive", title: "PDF not made", description: problem instanceof Error ? problem.message : "Try again." });
      void reload();
    } finally {
      setDownloading(false);
    }
  }

  const report = result?.report ?? null;
  const failed = error !== null && !isStale;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        actions={
          <Button size="lg" disabled={!report || isStale || failed || downloading || !ready} onClick={() => report && void download(report)}>
            {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
            <span>{downloading ? "Making the PDF" : "Download PDF"}</span>
          </Button>
        }
      />
      <Card>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div className="space-y-2.5">
            <ChoiceGroup
              aria-label="Report"
              className="sm:grid-cols-3 lg:grid-cols-5"
              value={reportType}
              onValueChange={(type) => setConfiguration((current) => switchReport(current, type as ReportType))}
              choices={REPORT_PRESETS.map((preset) => ({ value: preset.id, label: preset.shortLabel }))}
            />
            <p className="text-sm text-[var(--foreground-secondary)]">{getReportPresetById(reportType).description}</p>
          </div>
          <DateFilter id="report" value={range} onChange={(next) => setConfiguration((current) => ({ ...current, dateRange: { preset: next.datePreset, fromDate: next.fromDate, toDate: next.toDate } }))} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Pick label="Department" all="All departments" value={filters.departmentId} options={named(options.departments)} onChange={pickDepartment} />
            <Pick label="Category" all="All categories" value={filters.categoryId} options={named(options.categories.filter(inDepartment))} onChange={(categoryId) => filter({ categoryId })} />
            <Pick label="Person" all="Everyone" value={filters.actorUserId} options={named(options.staffMembers.filter(inDepartment))} onChange={(actorUserId) => filter({ actorUserId })} />
          </div>
          {getReportPresetById(reportType).defaultDetailSections.length > 0 ? (
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm font-medium text-[var(--foreground)] sm:w-fit">
              List every entry
              <Switch checked={showsEntries} onCheckedChange={showEntries} />
            </label>
          ) : null}
        </CardContent>
      </Card>

      {!ready ? (
        <EmptyState title="Choose both dates" description="Pick the first and the last day of the report." />
      ) : failed ? (
        <ErrorState title="Unable to make this report" description={error} onRetry={() => void reload()} />
      ) : report ? (
        <div className={cn("transition-opacity duration-150", isStale && "opacity-60")} aria-busy={isStale}>
          <ReportPreviewPanel report={report} />
        </div>
      ) : (
        <LoadingState label="Making the report" rows={6} />
      )}
    </div>
  );
}
