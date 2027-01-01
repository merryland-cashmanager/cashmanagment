"use client";

import * as React from "react";
import { ChevronDown, Download, FileText, Loader2, RefreshCw } from "lucide-react";
import { EmptyState, ErrorState, LoadingState, Notice, PageHeader, PageSkeleton, Pick } from "@/components/shared";
import { Button, Card, CardContent, Checkbox, ChoiceGroup, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import { DateFilter, isRangeReady } from "@/features/history/date-filter";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { useErrorToast } from "@/hooks/use-error-toast";
import { useLiveData } from "@/hooks/use-live-data";
import { cn } from "@/lib/utils";
import { reportService } from "@/services";
import { toast } from "@/stores";
import type { ReportConfiguration, ReportData, ReportDetailLevel, ReportFilterOptionItem, ReportSectionId, ReportTransactionTypeFilter, ReportType } from "@shared/types/report";
import { DETAIL_ONLY_SECTION_SET, REPORT_PRESETS, REPORT_SECTION_DEFINITIONS, buildDefaultReportConfiguration, getReportPresetById, resolveSectionsForPresetAndDetailLevel } from "@shared/utils/report-options";
import { ReportPreviewPanel } from "./components/report-preview-panel";

const TYPES: readonly { id: ReportTransactionTypeFilter; name: string }[] = [
  { id: "cash_in", name: "Cash In" },
  { id: "expense", name: "Expenses" },
  { id: "handover", name: "Handovers" },
  { id: "adjustment", name: "Count differences" },
];
const LEVELS: readonly { id: ReportDetailLevel; name: string }[] = [
  { id: "summary_only", name: "Totals" },
  { id: "detailed_only", name: "Every entry" },
  { id: "summary_and_details", name: "Totals and every entry" },
];

const named = (items: readonly ReportFilterOptionItem[]) => items.map((item) => ({ id: item.id, name: item.label }));
/** Handovers and count differences belong to the whole counter, not to a department. */
const isWholeCounter = (type: ReportTransactionTypeFilter) => type === "handover" || type === "adjustment";

/** Another report keeps the dates and filters, and starts with its own usual sections. */
function switchReport(current: ReportConfiguration, type: ReportType): ReportConfiguration {
  const next = buildDefaultReportConfiguration(type);
  return { ...next, dateRange: current.dateRange, filters: { ...current.filters, transactionType: next.filters.transactionType } };
}

/** A section that lists entries can't be in a report of totals only, so ticking one shows both. */
function toggleSection(current: ReportConfiguration, id: ReportSectionId): ReportConfiguration {
  const selectedSections = current.selectedSections.includes(id) ? current.selectedSections.filter((item) => item !== id) : [...current.selectedSections, id];
  const detailLevel = current.detailLevel === "summary_only" && DETAIL_ONLY_SECTION_SET.has(id) ? "summary_and_details" : current.detailLevel;
  return { ...current, selectedSections, detailLevel };
}

export function ReportsView() {
  const { data: options, error: optionsError, reload: reloadOptions } = useLiveData("report:options", () => reportService.getReportBuilderOptions());
  const [configuration, setConfiguration] = React.useState<ReportConfiguration>(() => buildDefaultReportConfiguration());
  const [made, setMade] = React.useState<{ report: ReportData; key: string } | null>(null);
  const [outdated, setOutdated] = React.useState(false);
  const [error, setError] = React.useState("");
  const [making, setMaking] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [showSections, setShowSections] = React.useState(false);
  const request = React.useRef(0);
  useErrorToast("Report not made", error);
  useDataRefresh(() => setOutdated(true));

  if (!options) {
    if (!optionsError) return <PageSkeleton kind="reports" label="Loading reports" />;
    return <ErrorState title="Unable to open Reports" description={optionsError} onRetry={() => void reloadOptions()} />;
  }

  const { reportType, filters, detailLevel, dateRange, selectedSections } = configuration;
  const range = { datePreset: dateRange.preset, fromDate: dateRange.fromDate ?? "", toDate: dateRange.toDate ?? "" };
  const key = JSON.stringify(configuration);
  const isOld = made !== null && (outdated || made.key !== key);
  const change = (next: (current: ReportConfiguration) => ReportConfiguration) => {
    setConfiguration(next);
    setError("");
  };
  const filter = (next: Partial<typeof filters>) => change((current) => ({ ...current, filters: { ...current.filters, ...next } }));
  const inDepartment = (item: ReportFilterOptionItem | undefined, departmentId: string) =>
    departmentId === "all" || !item?.departmentId || item.departmentId === departmentId || Boolean(item.historicalDepartmentIds?.includes(departmentId));
  const anyType = isWholeCounter(filters.transactionType) ? { transactionType: "all" as const } : {};

  function pickDepartment(departmentId: string) {
    const keep = (items: readonly ReportFilterOptionItem[], id: string) => (inDepartment(items.find((item) => item.id === id), departmentId) ? id : "all");
    filter({
      ...(departmentId === "all" ? {} : anyType),
      departmentId,
      categoryId: keep(options?.categories ?? [], filters.categoryId),
      actorUserId: keep(options?.staffMembers ?? [], filters.actorUserId),
    });
  }

  async function generate() {
    const mine = ++request.current;
    setMaking(true);
    setError("");
    const result = await reportService.getReportPreviewData(configuration);
    if (mine !== request.current) return;
    setMaking(false);
    if (!result.ok) return setError(result.error.message);
    setOutdated(false);
    setMade({ report: result.data.report, key });
  }

  async function download(report: ReportData) {
    setDownloading(true);
    try {
      const check = await reportService.verifyPdfDownloadAuthorization(report);
      if (!check.ok) {
        if (check.error.code === "conflict" || check.error.code === "date_rollover") setOutdated(true);
        throw new Error(check.error.message);
      }
      // Large, and only needed here.
      const { generateReportPdfBlob, triggerBrowserPdfDownload } = await import("./pdf/generate-report-pdf");
      triggerBrowserPdfDownload(await generateReportPdfBlob(report), report.suggestedFileName);
      toast({ variant: "success", title: "PDF downloaded", description: report.suggestedFileName });
    } catch (problem) {
      toast({ variant: "destructive", title: "PDF not made", description: problem instanceof Error ? problem.message : "Try again." });
    } finally {
      setDownloading(false);
    }
  }

  const ready = isRangeReady(range);
  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description="Choose a report and dates, generate the preview, then download the PDF." />
      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          <div className="space-y-2.5">
            <ChoiceGroup
              aria-label="Report"
              className="sm:grid-cols-3 lg:grid-cols-5"
              value={reportType}
              onValueChange={(type) => change((current) => switchReport(current, type as ReportType))}
              choices={REPORT_PRESETS.map((preset) => ({ value: preset.id, label: preset.shortLabel }))}
            />
            <p className="text-sm text-[var(--foreground-secondary)]">{getReportPresetById(reportType).description}</p>
          </div>

          <DateFilter id="report" value={range} onChange={(next) => change((current) => ({ ...current, dateRange: { preset: next.datePreset, fromDate: next.fromDate, toDate: next.toDate } }))} />

          <Tabs
            filter
            value={detailLevel}
            onValueChange={(level) =>
              change((current) => ({ ...current, detailLevel: level as ReportDetailLevel, selectedSections: resolveSectionsForPresetAndDetailLevel(current.reportType, level as ReportDetailLevel) }))
            }
          >
            <TabsList aria-label="What to show">
              {LEVELS.map((level) => (
                <TabsTrigger key={level.id} value={level.id}>
                  {level.name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Pick label="Department" all="All departments" value={filters.departmentId} options={named(options.departments)} onChange={pickDepartment} />
            <Pick
              label="Category"
              all="All categories"
              value={filters.categoryId}
              options={named(options.categories.filter((item) => inDepartment(item, filters.departmentId)))}
              onChange={(categoryId) => filter({ ...(categoryId === "all" ? {} : anyType), categoryId })}
            />
            <Pick label="Person" all="Everyone" value={filters.actorUserId} options={named(options.staffMembers.filter((item) => inDepartment(item, filters.departmentId)))} onChange={(actorUserId) => filter({ actorUserId })} />
            <Pick
              label="Kind of entry"
              all="All kinds"
              value={filters.transactionType}
              options={TYPES}
              onChange={(type) => filter({ transactionType: type as ReportTransactionTypeFilter, ...(isWholeCounter(type as ReportTransactionTypeFilter) ? { departmentId: "all", categoryId: "all" } : {}) })}
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" aria-expanded={showSections} aria-controls="report-sections" onClick={() => setShowSections((open) => !open)}>
                <span>Choose sections ({selectedSections.length})</span>
                <ChevronDown className={cn("transition-transform duration-150", showSections && "rotate-180")} aria-hidden="true" />
              </Button>
              {showSections ? (
                <>
                  <Button variant="ghost" onClick={() => change((current) => ({ ...current, selectedSections: resolveSectionsForPresetAndDetailLevel(current.reportType, current.detailLevel) }))}>
                    Usual sections
                  </Button>
                  <Button variant="ghost" onClick={() => change((current) => ({ ...current, selectedSections: [] }))}>
                    Clear all
                  </Button>
                </>
              ) : null}
            </div>
            <div id="report-sections" hidden={!showSections}>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {REPORT_SECTION_DEFINITIONS.map((section) => (
                  <label
                    key={section.id}
                    htmlFor={`section-${section.id}`}
                    className={cn(
                      "flex min-h-12 cursor-pointer items-start gap-3 rounded-[12px] border p-3 text-sm transition-[box-shadow,background-color] duration-150",
                      selectedSections.includes(section.id) ? "border-[var(--primary)]/35 bg-[#287653]/8 shadow-[var(--shadow-recessed-sm)]" : "border-white/50 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                    )}
                  >
                    <Checkbox id={`section-${section.id}`} checked={selectedSections.includes(section.id)} onCheckedChange={() => change((current) => toggleSection(current, section.id))} />
                    <span className="min-w-0">
                      <span className="block font-semibold text-[var(--foreground)]">{section.label}</span>
                      <span className="block text-xs text-[var(--foreground-secondary)]">{section.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-sm font-medium break-words text-[var(--destructive)]">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" disabled={making || !ready || selectedSections.length === 0} onClick={() => void generate()}>
              {making ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileText aria-hidden="true" />}
              <span>{making ? "Making the report" : "Generate Preview"}</span>
            </Button>
            <Button size="lg" variant="secondary" disabled={!made || isOld || making || downloading} onClick={() => made && void download(made.report)}>
              {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              <span>{downloading ? "Making the PDF" : "Download PDF"}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {making && !made ? <LoadingState label="Making the report" rows={6} /> : null}
      {!making && !made ? <EmptyState title="No preview yet" description={ready ? "Press Generate Preview to see the report here." : "Choose both dates, then press Generate Preview."} /> : null}
      {made ? (
        <div className="space-y-5">
          {isOld && !making ? (
            <Notice icon={RefreshCw} title="This preview is old">
              {outdated ? "Something was saved since it was made." : "You changed what the report should show."} Press Generate Preview again before you download it.
            </Notice>
          ) : null}
          <div className={cn("transition-opacity duration-150", (isOld || making) && "opacity-60")} aria-busy={making}>
            <ReportPreviewPanel report={made.report} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
