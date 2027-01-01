import * as React from "react";
import { CheckCircle2, TrendingDown, TrendingUp } from "lucide-react";
import { AmountDisplay, StatusBadge } from "@/components/shared";
import { Badge } from "@/components/ui";
import type { ClosingLifecycleStage, ClosingSubmissionRevision } from "@shared/types/closing";
import { formatDateTimeIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";

export function LifecycleBadge({ lifecycle }: { lifecycle: ClosingLifecycleStage }) {
  return <StatusBadge status={lifecycle === "recount_required" ? "recount" : lifecycle} />;
}

/** Says in words, colour and sign whether the cash matched. */
export function DifferenceBadge({ paise }: { paise: number }) {
  if (paise === 0) {
    return (
      <Badge variant="success">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Matches
      </Badge>
    );
  }
  const Icon = paise < 0 ? TrendingDown : TrendingUp;
  return (
    <Badge variant={paise < 0 ? "destructive" : "warning"} className="tabular-nums-inr">
      <Icon className="size-3.5" aria-hidden="true" />
      {formatINR(Math.abs(paise))} {paise < 0 ? "short" : "extra"}
    </Badge>
  );
}

export function EarlierCounts({ title = "Earlier counts", counts }: { title?: string; counts: readonly ClosingSubmissionRevision[] }) {
  if (counts.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--foreground)]">{title}</h3>
      <ul className="divide-y divide-[var(--hairline)] text-sm">
        {counts.map((count) => (
          <li key={count.revisionNumber} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5">
            <div className="min-w-0 space-y-0.5">
              <p className="font-medium text-[var(--foreground)]">{count.submittedByName}</p>
              <p className="text-xs break-words text-[var(--foreground-secondary)]">
                {formatDateTimeIST(count.submittedAt)}
                {count.remarks ? ` · ${count.remarks}` : ""}
              </p>
              {count.recountReasonRequested ? <p className="text-xs break-words text-[var(--foreground-secondary)]">Reopened: {count.recountReasonRequested}</p> : null}
            </div>
            <div className="flex items-center gap-2">
              <AmountDisplay paise={count.actualCountedPaise} size="sm" />
              <DifferenceBadge paise={count.differencePaise} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
