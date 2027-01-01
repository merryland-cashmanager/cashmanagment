"use client";

import * as React from "react";
import { ArrowRight, Loader2, TriangleAlert } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, Button } from "@/components/ui";
import { formatBusinessDate } from "@shared/utils/dates";
import { LARGE_AMOUNT_PAISE } from "@shared/utils/limits";
import { formatINR } from "@shared/utils/money";
import type { EntryReview } from "./use-entry-form";

interface EntryReviewDialogProps {
  title: string;
  review: EntryReview | null;
  details: readonly string[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function Change({ label, from, to }: { label: string; from: number; to: number }) {
  return (
    <p className="tabular-nums-inr flex flex-wrap items-center gap-x-1.5">
      {label} {formatINR(from)}
      <ArrowRight className="size-3.5" aria-label="becomes" />
      <strong className="font-semibold">{formatINR(to)}</strong>
    </p>
  );
}

/** The last look before money is saved. */
export function EntryReviewDialog({ title, review, details, busy, onCancel, onConfirm }: EntryReviewDialogProps) {
  const rows = review?.preview?.rows ?? [];
  const issue = review?.preview?.issue;
  return (
    <AlertDialog open={review !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <AlertDialogContent>
        {review ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Save this {title}?</AlertDialogTitle>
              <p className="tabular-nums-inr text-3xl font-semibold break-words text-[var(--foreground)]">{formatINR(review.amountPaise)}</p>
              <AlertDialogDescription className="break-words">{details.join(" · ")}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="mt-4 space-y-4 text-sm">
              {review.amountPaise >= LARGE_AMOUNT_PAISE ? (
                <p className="flex items-start gap-2.5 rounded-[14px] bg-[var(--warning-soft)] p-3.5 text-[var(--foreground)]">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                  This is a large amount. Check there is no extra zero.
                </p>
              ) : null}
              {rows.length > 0 ? (
                <ul className="divide-y divide-[var(--hairline)] text-[var(--foreground-secondary)]">
                  {rows.map((row) => (
                    <li key={row.day} className="space-y-1 py-2.5">
                      <p className="font-medium text-[var(--foreground)]">
                        {formatBusinessDate(row.day)}
                        {row.status === "submitted" ? " · must be counted again" : ""}
                      </p>
                      {row.opening !== row.nextOpening ? <Change label="Opening cash" from={row.opening} to={row.nextOpening} /> : null}
                      <Change label="Cash in counter" from={row.before} to={row.after} />
                    </li>
                  ))}
                </ul>
              ) : null}
              {issue ? (
                <p role="alert" className="font-medium text-[var(--destructive)]">
                  {issue}
                </p>
              ) : null}
            </div>
            <AlertDialogFooter>
              <Button variant="secondary" size="lg" disabled={busy} onClick={onCancel}>
                Go back
              </Button>
              <Button size="lg" disabled={busy || Boolean(issue)} onClick={onConfirm}>
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                <span>{busy ? "Saving" : "Yes, save"}</span>
              </Button>
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}
