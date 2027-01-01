"use client";

import * as React from "react";
import { Details, EmptyState, ErrorState, Field, FormDialog, LoadingState, Pick } from "@/components/shared";
import { Badge, Button, Card, CardContent, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Tabs, TabsList, TabsTrigger, Textarea } from "@/components/ui";
import { CorrectionDialog } from "@/features/transactions/correction-dialog";
import { EntryDialog } from "@/features/transactions/entry-dialog";
import { useLiveData } from "@/hooks/use-live-data";
import { correctionService, transactionService } from "@/services";
import { toast } from "@/stores";
import type { CorrectionRequest } from "@shared/types/correction";
import type { CorrectionRequestStatus } from "@shared/types/transaction";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { CORRECTION_LIMITS } from "@shared/utils/limits";
import { formatINR } from "@shared/utils/money";

const STATUS: Record<CorrectionRequestStatus, { label: string; variant: "warning" | "success" | "destructive" }> = {
  pending: { label: "Waiting", variant: "warning" },
  corrected: { label: "Done", variant: "success" },
  rejected: { label: "Refused", variant: "destructive" },
};

/** Each thing staff asked to change, as it is and as it should be. */
function changesIn(request: CorrectionRequest): readonly (readonly [string, React.ReactNode])[] {
  const { originalSnapshot: now, proposedChanges: asked } = request;
  const row = (label: string, from?: string | number, to?: string | number) =>
    to === undefined || (to || "") === (from ?? "")
      ? null
      : ([
          label,
          <span key={label}>
            <span className="text-[var(--foreground-secondary)] line-through">{from || "blank"}</span> {to || "blank"}
          </span>,
        ] as const);
  return [
    row("Amount", formatINR(now.amountPaise), asked.amountPaise === undefined ? undefined : formatINR(asked.amountPaise)),
    row("Category", now.categoryName, asked.categoryId ? request.proposedCategoryName : undefined),
    row("Customer", now.customerName, asked.customerName),
    row("Batch reference", now.consolidatedReference, asked.consolidatedReference),
    row("Number of sales", now.salesCount, asked.salesCount),
    row("Spent on", now.purpose, asked.purpose),
    row("Paid to", now.recipient, asked.recipient),
    row("Remarks", now.remarks, asked.remarks),
  ].filter((item) => item !== null);
}

function RefuseDialog({ request, onClose }: { request: CorrectionRequest; onClose: () => void }) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  async function refuse() {
    if (!reason.trim()) {
      setError("Say why, so they know what to do.");
      return false;
    }
    const result = await correctionService.rejectCorrectionRequest({ requestId: request.id, reason: reason.trim(), idempotencyKey });
    if (!result.ok) return result.error.message;
    toast({ variant: "success", title: "Request refused", description: "The entry stays as it is." });
    return null;
  }

  return (
    <FormDialog title="Refuse this request?" description={`${request.originalTransactionRef} stays as it is.`} submitLabel="Refuse" destructive onSubmit={refuse} onClose={onClose}>
      <Field id="refuse-reason" label={`Answer to ${request.requestedByName}`} counter required error={error}>
        <Textarea
          rows={3}
          maxLength={CORRECTION_LIMITS.REASON_MAX}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError("");
          }}
        />
      </Field>
    </FormDialog>
  );
}

/** Loads the entry first: the fix must start from what is saved now. */
function FixDialog({ request, onClose }: { request: CorrectionRequest; onClose: () => void }) {
  const { data, error, reload } = useLiveData(`entry:${request.originalTransactionId}`, () => transactionService.getEntry(request.originalTransactionId));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {data ? (
          <CorrectionDialog entry={data} request={request} onBack={onClose} onDone={onClose} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Fix this entry</DialogTitle>
              <DialogDescription className="sr-only">Loading the entry</DialogDescription>
            </DialogHeader>
            <div className="mt-4">{error ? <ErrorState title="Unable to open this entry" description={error} onRetry={() => void reload()} /> : <LoadingState label="Loading entry" rows={3} />}</div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RequestsTab() {
  const { data, error, reload } = useLiveData("history:requests", () => correctionService.getAdminCorrectionRequests());
  const [status, setStatus] = React.useState<"all" | CorrectionRequestStatus>("all");
  const [person, setPerson] = React.useState("all");
  const [day, setDay] = React.useState("all");
  const [open, setOpen] = React.useState<{ kind: "fix" | "refuse"; request: CorrectionRequest } | null>(null);
  const [openEntry, setOpenEntry] = React.useState<string | null>(null);

  if (!data) {
    if (!error) return <LoadingState label="Loading requests" rows={3} />;
    return <ErrorState title="Unable to show requests" description={error} onRetry={() => void reload()} />;
  }
  if (data.requests.length === 0) return <EmptyState title="No requests" description="When staff ask you to fix an entry, it shows here." />;
  const shown = data.requests.filter((request) => (status === "all" || request.status === status) && (person === "all" || request.requestedByUserId === person) && (day === "all" || request.businessDate === day));
  const days = [...new Set(data.requests.map((request) => request.businessDate))].toSorted().toReversed();
  return (
    <div className="space-y-4">
      <Tabs filter value={status} onValueChange={(next) => setStatus(next as typeof status)}>
        <TabsList aria-label="Status">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="pending">Waiting ({data.pendingCount})</TabsTrigger>
          <TabsTrigger value="corrected">Done</TabsTrigger>
          <TabsTrigger value="rejected">Refused</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <Pick label="Person" all="Everyone" value={person} options={data.staffMembers} onChange={setPerson} />
        <Pick label="Day" all="All days" value={day} options={days.map((date) => ({ id: date, name: formatBusinessDate(date) }))} onChange={setDay} />
      </div>
      {shown.length === 0 ? <EmptyState title="None here" description="Choose another status, person or day to see the rest." /> : null}
      {shown.map((request) => {
        const entry = request.originalSnapshot;
        return (
          <Card key={request.id}>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base font-semibold break-words text-[var(--foreground)]">
                    {request.kind === "reversal_only" ? "Cancel" : "Change"} {entry.categoryName} · {formatINR(entry.amountPaise)}
                  </h3>
                  <p className="text-sm text-[var(--foreground-secondary)]">
                    {request.requestedByName} · {formatDateTimeIST(request.requestedAt)}
                  </p>
                </div>
                <Badge variant={STATUS[request.status].variant}>{STATUS[request.status].label}</Badge>
              </div>
              <p className="text-sm break-words text-[var(--foreground)]">“{request.reason}”</p>
              {request.kind === "reversal_only" ? null : <Details rows={changesIn(request)} />}
              {request.status !== "pending" ? (
                <p className="text-sm break-words text-[var(--foreground-secondary)]">
                  {STATUS[request.status].label} by {request.resolvedByName}
                  {request.resolvedAt ? `, ${formatDateTimeIST(request.resolvedAt)}` : ""}
                  {request.status === "rejected" && request.resolutionReason ? `: ${request.resolutionReason}` : ""}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2.5">
                {request.status === "pending" ? (
                  <>
                    <Button onClick={() => setOpen({ kind: "fix", request })}>{request.kind === "reversal_only" ? "Check and cancel" : "Check and fix"}</Button>
                    <Button variant="secondary" onClick={() => setOpen({ kind: "refuse", request })}>
                      Refuse
                    </Button>
                  </>
                ) : null}
                <Button variant="ghost" onClick={() => setOpenEntry(request.originalTransactionId)}>
                  See entry
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
      {open?.kind === "fix" ? <FixDialog request={open.request} onClose={() => setOpen(null)} /> : null}
      {open?.kind === "refuse" ? <RefuseDialog request={open.request} onClose={() => setOpen(null)} /> : null}
      <EntryDialog id={openEntry} onClose={() => setOpenEntry(null)} />
    </div>
  );
}
