"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminReports } from "@/features/reports/hooks/use-admin-reports";
import { ReportPreviewPanel } from "@/features/reports/components/report-preview-panel";
import { formatBusinessDate, resolveIstDateRange } from "@/lib/dates";
import {
  REPORT_PRESETS,
  REPORT_SECTION_DEFINITIONS,
  getReportPresetById,
  resolveSectionsForPresetAndDetailLevel,
} from "@/lib/reports";
import { cn } from "@/lib/utils";
import type {
  HistoryDatePreset,
  ReportDetailLevel,
  ReportTransactionTypeFilter,
} from "@/types";

export function AdminReportsView() {
  const {
    options,
    optionsLoading,
    optionsError,
    reloadOptions,
    configuration,
    filterNotice,
    availableCategories,
    availableStaff,
    previewLoading,
    previewError,
    previewState,
    isPreviewStale,
    staleReason,
    pdfState,
    selectPreset,
    setDatePreset,
    setCustomDates,
    setDetailLevel,
    setDepartmentFilter,
    setCategoryFilter,
    setStaffFilter,
    setTransactionTypeFilter,
    clearFilters,
    toggleSection,
    setSelectedSections,
    resetConfiguration,
    generatePreview,
    downloadPdf,
  } = useAdminReports();

  const [filtersExpanded, setFiltersExpanded] = React.useState(false);
  const [sectionsExpanded, setSectionsExpanded] = React.useState(true);

  if (optionsLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Reports"
          description="Loading report presets, departments, categories, and ledger coverage..."
        />
        <Card>
          <CardContent className="p-5 sm:p-6">
            <LoadingState label="Loading Report Builder..." rows={4} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (optionsError || !options) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Reports"
          description="Admin-only flexible financial reporting and A4 PDF export."
        />
        <ErrorState
          title="Unable to load Report Builder"
          description={optionsError ?? "Report options could not be loaded."}
          onRetry={() => void reloadOptions()}
        />
      </div>
    );
  }

  const activePreset = getReportPresetById(configuration.reportType);
  const activeFilterCount =
    (configuration.filters.departmentId !== "all" ? 1 : 0) +
    (configuration.filters.categoryId !== "all" ? 1 : 0) +
    (configuration.filters.actorUserId !== "all" ? 1 : 0) +
    (configuration.filters.transactionType !== "all" ? 1 : 0);

  const resolvedPreviewRange = resolveIstDateRange({
    preset: configuration.dateRange.preset,
    currentBusinessDate: options.currentBusinessDate,
    customFrom: configuration.dateRange.fromDate,
    customTo: configuration.dateRange.toDate,
  });

  const canDownloadPdf =
    Boolean(previewState) &&
    !isPreviewStale &&
    !previewLoading &&
    pdfState.status !== "generating";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Build correction-aware financial reports across the shared physical counter and export print-friendly A4 PDFs."
        badge={
          <StatusBadge
            status="demo"
            label={`IST · ${formatBusinessDate(options.currentBusinessDate)}`}
          />
        }
        actions={
          <Button
            type="button"
            variant="secondary"
            size="default"
            onClick={resetConfiguration}
            className="min-h-11 gap-2"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>Reset</span>
          </Button>
        }
      />

      {/* Report Configuration Builder Card */}
      <Card>
        <CardContent className="space-y-6 p-4 sm:p-6">
          {/* 1. Report Type Selector (10 Presets) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-sm font-semibold">
                1. Report Type Preset
              </Label>
              <Badge variant="neutral">{activePreset.label}</Badge>
            </div>

            <div
              role="radiogroup"
              aria-label="Report presets"
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
            >
              {REPORT_PRESETS.map((preset) => {
                const isSelected = configuration.reportType === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`report-preset-${preset.id}`}
                    onClick={() => selectPreset(preset.id)}
                    className={cn(
                      "flex min-h-12 cursor-pointer flex-col items-start justify-between gap-1 rounded-[12px] px-3 py-2.5 text-left transition-[box-shadow,border-color,background-color] duration-150",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      isSelected
                        ? "border-2 border-[var(--primary)] bg-[#287653]/10 text-[var(--foreground)] shadow-[var(--shadow-selected)]"
                        : "border border-white/60 bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)] hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised)]"
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold leading-snug">
                        {preset.shortLabel}
                      </span>
                      {isSelected ? (
                        <Check
                          className="size-3.5 shrink-0 text-[var(--primary)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="line-clamp-1 text-[10px] text-[var(--muted-foreground)]">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[var(--foreground-secondary)]">
              {activePreset.description}
            </p>
          </div>

          <Separator />

          {/* 2. Date Range & Detail Level */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-sm font-semibold">
                  2. Reporting Period (IST)
                </Label>
                {resolvedPreviewRange.ok ? (
                  <span className="text-xs font-medium text-[var(--primary)]">
                    {resolvedPreviewRange.fromDate === resolvedPreviewRange.toDate
                      ? formatBusinessDate(resolvedPreviewRange.fromDate)
                      : `${formatBusinessDate(
                          resolvedPreviewRange.fromDate
                        )} → ${formatBusinessDate(resolvedPreviewRange.toDate)}`}
                  </span>
                ) : null}
              </div>

              <Tabs filter
                value={configuration.dateRange.preset}
                onValueChange={(v) => setDatePreset(v as HistoryDatePreset)}
              >
                <TabsList className="flex-wrap">
                  <TabsTrigger value="today">Today</TabsTrigger>
                  <TabsTrigger value="yesterday">Yesterday</TabsTrigger>
                  <TabsTrigger value="last_7_days">Last 7 Days</TabsTrigger>
                  <TabsTrigger value="this_month">This Month</TabsTrigger>
                  <TabsTrigger value="custom">Custom Range</TabsTrigger>
                </TabsList>
              </Tabs>

              {configuration.dateRange.preset === "custom" ? (
                <div className="grid gap-3 rounded-[14px] bg-[var(--surface-subtle)]/60 p-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="report-from-date" required>
                      From Date (IST)
                    </Label>
                    <Input
                      id="report-from-date"
                      type="date"
                      max={options.currentBusinessDate}
                      value={configuration.dateRange.fromDate ?? ""}
                      onChange={(e) =>
                        setCustomDates(
                          e.target.value,
                          configuration.dateRange.toDate ?? ""
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="report-to-date" required>
                      To Date (IST)
                    </Label>
                    <Input
                      id="report-to-date"
                      type="date"
                      max={options.currentBusinessDate}
                      value={configuration.dateRange.toDate ?? ""}
                      onChange={(e) =>
                        setCustomDates(
                          configuration.dateRange.fromDate ?? "",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-2.5">
              <Label className="text-sm font-semibold">
                3. Report Detail Level
              </Label>
              <Tabs filter
                value={configuration.detailLevel}
                onValueChange={(v) => setDetailLevel(v as ReportDetailLevel)}
              >
                <TabsList className="flex-wrap">
                  <TabsTrigger value="summary_only">Summary Only</TabsTrigger>
                  <TabsTrigger value="detailed_only">
                    Detailed Transactions
                  </TabsTrigger>
                  <TabsTrigger value="summary_and_details">
                    Summary + Detailed
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-xs text-[var(--foreground-secondary)]">
                {configuration.detailLevel === "summary_only"
                  ? "Aggregate totals, counts, and breakdown tables without per-transaction rows."
                  : configuration.detailLevel === "detailed_only"
                    ? "Focused transaction and operational rows with essential identification."
                    : "Combined aggregate summaries, breakdowns, and detailed transaction rows."}
              </p>
            </div>
          </div>

          <Separator />

          {/* 4. Advanced Filters */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={filtersExpanded}
                onClick={() => setFiltersExpanded((prev) => !prev)}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-2 text-sm font-semibold text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <Filter className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span>4. Advanced Filters</span>
                {activeFilterCount > 0 ? (
                  <Badge variant="success" className="text-[10px]">
                    {activeFilterCount} Active
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    All Data
                  </Badge>
                )}
                {filtersExpanded ? (
                  <ChevronUp className="size-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                )}
              </button>

              {activeFilterCount > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={clearFilters}
                  className="min-h-11"
                >
                  Clear Filters
                </Button>
              ) : null}
            </div>

            {filtersExpanded ? (
              <div className="space-y-3 rounded-[14px] bg-[var(--surface-subtle)]/55 p-3.5 sm:p-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="report-filter-department">Department</Label>
                    <Select
                      value={configuration.filters.departmentId}
                      onValueChange={setDepartmentFilter}
                    >
                      <SelectTrigger id="report-filter-department">
                        <SelectValue placeholder="All Departments" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Departments</SelectItem>
                        {options.departments.map((dept) => (
                          <SelectItem key={dept.id} value={dept.id}>
                            {dept.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="report-filter-category">Category</Label>
                    <Select
                      value={configuration.filters.categoryId}
                      onValueChange={setCategoryFilter}
                    >
                      <SelectTrigger id="report-filter-category">
                        <SelectValue placeholder="All Categories" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {availableCategories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="report-filter-staff">Staff Member</Label>
                    <Select
                      value={configuration.filters.actorUserId}
                      onValueChange={setStaffFilter}
                    >
                      <SelectTrigger id="report-filter-staff">
                        <SelectValue placeholder="All Staff" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Staff</SelectItem>
                        {availableStaff.map((staff) => (
                          <SelectItem key={staff.id} value={staff.id}>
                            {staff.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="report-filter-type">
                      Transaction Type
                    </Label>
                    <Select
                      value={configuration.filters.transactionType}
                      onValueChange={(v) =>
                        setTransactionTypeFilter(
                          v as ReportTransactionTypeFilter
                        )
                      }
                    >
                      <SelectTrigger id="report-filter-type">
                        <SelectValue placeholder="All Types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Types</SelectItem>
                        <SelectItem value="cash_in">Cash In</SelectItem>
                        <SelectItem value="expense">Expenses</SelectItem>
                        <SelectItem value="handover">Cash Handover</SelectItem>
                        <SelectItem value="adjustment">
                          Signed Adjustments
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {filterNotice ? (
                  <p
                    role="status"
                    className="text-xs font-medium text-[var(--warning)]"
                  >
                    {filterNotice}
                  </p>
                ) : (
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Filters refine activity totals, breakdowns, and detailed
                    rows without redefining the global shared cash balance.
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <Separator />

          {/* 5. Configurable Report Sections */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={sectionsExpanded}
                onClick={() => setSectionsExpanded((prev) => !prev)}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-2 text-sm font-semibold text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <SlidersHorizontal
                  className="size-4 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <span>5. Configurable Report Sections</span>
                <Badge variant="neutral" className="text-[10px]">
                  {configuration.selectedSections.length} Selected
                </Badge>
                {sectionsExpanded ? (
                  <ChevronUp className="size-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                )}
              </button>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setSelectedSections(
                      resolveSectionsForPresetAndDetailLevel(
                        configuration.reportType,
                        configuration.detailLevel
                      )
                    )
                  }
                  className="min-h-11"
                >
                  Preset Defaults
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedSections([])}
                  className="min-h-11"
                >
                  Clear All
                </Button>
              </div>
            </div>

            {sectionsExpanded ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {REPORT_SECTION_DEFINITIONS.map((section) => {
                  const checked = configuration.selectedSections.includes(
                    section.id
                  );
                  const checkboxId = `report-sec-${section.id}`;
                  return (
                    <label
                      key={section.id}
                      htmlFor={checkboxId}
                      className={cn(
                        "flex min-h-12 cursor-pointer items-start gap-3 rounded-[12px] p-3 text-xs transition-colors",
                        checked
                          ? "border border-[var(--primary)]/35 bg-[#287653]/8 shadow-[var(--shadow-recessed-sm)]"
                          : "border border-white/50 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                      )}
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={checked}
                        onCheckedChange={() => toggleSection(section.id)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0 space-y-0.5">
                        <span className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--foreground)]">
                          <span>{section.label}</span>
                          {section.kind === "detail" ? (
                            <Badge variant="outline" className="text-[9px]">
                              Detail
                            </Badge>
                          ) : null}
                        </span>
                        <span className="block text-[11px] leading-snug text-[var(--muted-foreground)]">
                          {section.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>

          <Separator />

          {/* Validation / Error / PDF Feedback */}
          {previewError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3.5 text-xs text-[var(--foreground)]"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                aria-hidden="true"
              />
              <span>{previewError}</span>
            </div>
          ) : null}

          {pdfState.status === "success" && pdfState.message ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[12px] border border-[var(--success)]/35 bg-[var(--success-soft)] p-3.5 text-xs text-[var(--foreground)]"
            >
              <Check
                className="mt-0.5 size-4 shrink-0 text-[var(--success)]"
                aria-hidden="true"
              />
              <span>{pdfState.message}</span>
            </div>
          ) : null}

          {pdfState.status === "error" && pdfState.message ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3.5 text-xs text-[var(--foreground)]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                  aria-hidden="true"
                />
                <span>{pdfState.message}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!canDownloadPdf}
                onClick={() => void downloadPdf()}
                className="min-h-11"
              >
                Retry PDF
              </Button>
            </div>
          ) : null}

          {/* Primary Action Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Button
                type="button"
                size="default"
                disabled={previewLoading}
                data-testid="generate-preview-btn"
                onClick={() => void generatePreview()}
                className="min-h-11 gap-2"
              >
                {previewLoading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                <span>
                  {previewLoading ? "Generating Preview..." : "Generate Preview"}
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="default"
                disabled={!canDownloadPdf}
                data-testid="download-pdf-btn"
                onClick={() => void downloadPdf()}
                className="min-h-11 gap-2"
              >
                {pdfState.status === "generating" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4 text-[var(--primary)]" aria-hidden="true" />
                )}
                <span>
                  {pdfState.status === "generating"
                    ? "Generating PDF..."
                    : "Download PDF"}
                </span>
              </Button>
            </div>

            <p className="text-xs text-[var(--muted-foreground)]">
              {previewState && !isPreviewStale
                ? `PDF filename: ${previewState.report.suggestedFileName}`
                : isPreviewStale
                  ? "Regenerate preview to enable PDF download."
                  : "Generate a data-driven preview before downloading PDF."}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Report Preview */}
      <ReportPreviewPanel
        report={previewState?.report ?? null}
        isLoading={previewLoading}
        isStale={isPreviewStale}
        staleReason={staleReason}
        onRegenerate={() => void generatePreview()}
      />
    </div>
  );
}
