# 10  Reports and PDF export

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](09_RECEIPT_STORAGE.md) / [Next](11_SECURITY_AND_DATA_INTEGRITY.md)

### Current presets from src/lib/reports.ts

Use REPORT_PRESETS and buildDefaultReportConfiguration. Defaults below are identifiers, including the initial transaction filter. Section lists describe available defaults. resolveSectionsForPresetAndDetailLevel selects the applicable set. The Admin can select summary_only, detailed_only or summary_and_details and supported sections.

| Preset and ID | Initial mode and filter | Summary sections • detail sections |
| --- | --- | --- |
| Complete Financial Report / complete_financial | summary_and_details / all | global_financial_summary, cash_in_summary, expense_summary, handover_summary, signed_adjustments, department_breakdown, category_breakdown, staff_breakdown, daily_closing_details, correction_summary • cash_in_details, expense_details, handover_details |
| Cash Collection Report / cash_collection | summary_and_details / cash_in | cash_in_summary, department_breakdown, category_breakdown, staff_breakdown • cash_in_details |
| Expense Report / expense | summary_and_details / expense | expense_summary, department_breakdown, category_breakdown, staff_breakdown • expense_details |
| Balance on Hand Report / balance_on_hand | summary_only / all | global_financial_summary, signed_adjustments, daily_closing_details • None |
| Cash Handover Report / handover | summary_and_details / handover | handover_summary • handover_details |
| Department-wise Report / department | summary_only / all | department_breakdown, category_breakdown • cash_in_details, expense_details |
| Category-wise Report / category | summary_only / all | category_breakdown • cash_in_details, expense_details |
| Staff-wise Report / staff | summary_only / all | staff_breakdown • cash_in_details, expense_details |
| Daily Closing Report / daily_closing | summary_only / all | daily_closing_details, signed_adjustments • None |
| Custom Report / custom | summary_and_details / all | global_financial_summary, department_breakdown, daily_closing_details • cash_in_details, expense_details |

### Query semantics

Check Admin, validate the ReportConfiguration and resolve inclusive IST dates. Support today, yesterday, last_7_days (today minus six through today), this_month (first through today) and custom fromDate and toDate. Reject invalid or reversed ranges and future dates. Show unavailable coverage before the known ledger, never invent zero opening. Missing dates do not imply physical counts.

Read one consistent ledger plus catalog and identity snapshot. Compute the range opening once. Include only effective records in ordinary breakdowns, using transaction-time actor, department and category snapshots. Keep Admin activity outside Staff totals. Group batches without inventing customer names. Show signed closing adjustments separately. Keep recorded timestamps distinct for earlier entries. Display original and correction references as lineage. Filter by departmentId, categoryId, actorUserId and transactionType. Return globalSummary and filteredSummary separately. A no-match query can still have a nonzero global balance.

An unresolved prior active day can make the opening provisional. An open final day does not by itself make the opening provisional. Q46 separated isProvisionalOpening and isProvisionalChain. Use verified closing only when eligible. Otherwise show expected ledger ending and warnings. No range filter may change the live dashboard balance.

### Authorization and PDF pipeline

src/services/report-service.ts binds the issued report object to its login and serialized content. src/features/reports/hooks/use-admin-reports.ts invalidates changed data and calls verifyPdfDownloadAuthorization before and after rendering. src/features/reports/pdf/generate-report-pdf.ts creates a nonempty Blob via @react-pdf/renderer, then triggerBrowserPdfDownload creates and removes a temporary anchor and schedules URL revocation after ten seconds. src/features/reports/pdf/report-pdf-document.tsx registers local Geist and formats the A4 report. No renderer replacement is required.

For the proposed API mint report_snapshots from a repeatable read. Bind canonical configuration, actor session, revision, catalog, date, generation timestamp and digest. Before rendering and before releasing download, compare the current versions, digest, authorization and date. A logout followed by login to the same account invalidates the old preview. Reject changes, clear stale objects and offer regeneration. Keep reports private and uncached. A client-generated file is not a server-signed artifact.

Count only selected Cash In, expense, handover, signed adjustment and correction audit detail rows. The existing ceiling is 500. Block oversized detail before download and offer shorter dates, narrower selection or summary-only. Test 499, 500, 501 and an 800-row summary. A large summary is not proof of unlimited performance. Verify repeated headers, page numbers, headings with data, valid references and no duplicate rows. On rendering failure remove temporary objects and allow retry against a fresh snapshot.

sanitizePdfText can substitute unsupported Malayalam and Indic glyphs. Warn users and avoid relying on substituted identities. Keep P24 open. Test Safari and installed Home Screen preview, download, share, filename, low-memory recovery and all three financial fixture outputs on physical devices.
