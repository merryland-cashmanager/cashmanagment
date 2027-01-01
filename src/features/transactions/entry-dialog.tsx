"use client";

import * as React from "react";
import { FileEdit } from "lucide-react";
import { AmountDisplay, Details, ErrorState, LoadingState } from "@/components/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { transactionService } from "@/services";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { CorrectionDialog } from "./correction-dialog";
import { ENTRY_META, cashEffect, entryState, entryTitle, type Entry } from "./entry-meta";

/** The entries a fix left behind, each one tap away. */
function RelatedEntries({ entry, onOpen }: { entry: AdminSafeTransaction; onOpen: (id: string) => void }) {
  const links = [
    ["Cancels", entry.reversesTransactionId, entry.reversesReferenceCode],
    ["Replaces", entry.replacesTransactionId, entry.replacesReferenceCode],
    ["Cancelled by", entry.reversedByTransactionId, entry.reversedByReferenceCode],
    ["Replaced by", entry.replacedByTransactionId, entry.replacedByReferenceCode],
  ] as const;
  if (links.every(([, id]) => !id)) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {links.map(([label, id, code]) =>
        id ? (
          <Button key={label} variant="secondary" size="sm" onClick={() => onOpen(id)}>
            {label} {code}
          </Button>
        ) : null
      )}
    </div>
  );
}

function rowsOf(entry: Entry): readonly (readonly [string, React.ReactNode])[] {
  const owner = "actorName" in entry ? entry : null;
  return [
    ["Customer or patient", entry.type === "cash_in" ? entry.customerName : null],
    ["Batch reference", entry.type === "cash_in" ? entry.consolidatedReference : null],
    ["Number of sales", entry.type === "cash_in" ? entry.salesCount : null],
    ["Spent on", entry.type === "expense" ? entry.purpose : null],
    ["Paid to", entry.type === "expense" ? entry.recipient : null],
    ["Handed over by", owner?.type === "handover" ? owner.sourceReference : null],
    ["Received by", owner?.type === "handover" ? owner.receivedByName : null],
    ["Reason", owner?.type === "adjustment" ? owner.adjustmentReason : null],
    ["Remarks", entry.remarks],
    ["Department", entry.type === "cash_in" || entry.type === "expense" ? entry.departmentName : null],
    ["Day", formatBusinessDate(entry.businessDate)],
    ["Saved at", formatDateTimeIST(entry.createdAt)],
    ["Saved by", owner?.actorName],
    ["Why it was added late", owner?.backdateReason],
    ["Fixed by", owner?.correctedByAdminName],
    ["Reference", entry.referenceCode],
  ];
}

function EntryBody({ id, onOpen, onClose }: { id: string; onOpen: (id: string) => void; onClose: () => void }) {
  const { data: entry, error, reload } = useLiveData(`entry:${id}`, () => transactionService.getEntry(id));
  const [fixing, setFixing] = React.useState(false);

  if (!entry) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Entry</DialogTitle>
          <DialogDescription className="sr-only">Details of one entry</DialogDescription>
        </DialogHeader>
        <div className="mt-4">{error ? <ErrorState title="Unable to open this entry" description={error} onRetry={() => void reload()} /> : <LoadingState label="Loading entry" rows={3} />}</div>
      </>
    );
  }

  const owner = "actorName" in entry ? entry : null;
  const request = owner ? null : "latestCorrectionRequest" in entry ? entry.latestCorrectionRequest : null;
  const state = entryState(entry);
  const canFix = owner ? owner.canAdminCorrect : "isEligibleForCorrectionRequest" in entry && entry.isEligibleForCorrectionRequest;
  const effect = cashEffect(entry);
  if (fixing) return <CorrectionDialog entry={entry} onBack={() => setFixing(false)} onDone={onClose} />;
  return (
    <>
      <DialogHeader>
        <DialogDescription className={entryTitle(entry) === ENTRY_META[entry.type].label ? "sr-only" : undefined}>{ENTRY_META[entry.type].label}</DialogDescription>
        <DialogTitle className="break-words">{entryTitle(entry)}</DialogTitle>
        <AmountDisplay paise={effect} showPlus tone={effect > 0 ? "positive" : entry.type === "expense" ? "negative" : "default"} className="text-3xl font-semibold" />
        {state ? (
          <div>
            <Badge variant={state.variant}>{state.label}</Badge>
          </div>
        ) : null}
      </DialogHeader>
      <div className="mt-4 space-y-4">
        {request ? (
          <p className="rounded-[14px] bg-[var(--warning-soft)] p-3.5 text-sm break-words text-[var(--foreground)]">
            You asked: {request.reason}
            {request.status === "rejected" && request.resolutionReason ? ` The owner answered: ${request.resolutionReason}` : ""}
          </p>
        ) : null}
        <Details rows={rowsOf(entry)} />
        {owner ? <RelatedEntries entry={owner} onOpen={onOpen} /> : null}
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        {canFix ? (
          <Button onClick={() => setFixing(true)}>
            <FileEdit aria-hidden="true" />
            <span>{owner ? "Fix this entry" : "Ask for a fix"}</span>
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}

/** Shows one entry, whoever is looking. Loads it itself, so a list only needs to say which. */
export function EntryDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>{id ? <Opened key={id} id={id} onClose={onClose} /> : null}</DialogContent>
    </Dialog>
  );
}

function Opened({ id, onClose }: { id: string; onClose: () => void }) {
  const [current, setCurrent] = React.useState(id);
  return <EntryBody key={current} id={current} onOpen={setCurrent} onClose={onClose} />;
}
