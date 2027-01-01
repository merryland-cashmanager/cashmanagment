import * as React from "react";
import { ChevronRight, Image as ImageIcon, Minus, Plus } from "lucide-react";
import { AmountDisplay } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { getTransactionPrimaryLabel } from "@/features/staff-dashboard/selectors/staff-selectors";
import { formatTimeIST } from "@shared/utils/dates";
import { cn } from "@/lib/utils";
import type { StaffSafeTransaction } from "@shared/types/transaction";

export interface TransactionListItemProps {
  transaction: StaffSafeTransaction;
  onSelect: (transactionId: string) => void;
}

export function TransactionListItem({
  transaction,
  onSelect,
}: TransactionListItemProps) {
  const isCashIn = transaction.type === "cash_in";
  const primaryLabel = getTransactionPrimaryLabel(transaction);

  return (
    <button
      type="button"
      onClick={() => onSelect(transaction.id)}
      className={cn(
        "group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3 py-3 text-left",
        "transition-colors duration-150 hover:bg-white/45 active:bg-white/60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          aria-hidden="true"
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-[10px] shadow-[var(--shadow-raised-sm)]",
            isCashIn
              ? "bg-[#1F6D47]/12 text-[var(--success)]"
              : "bg-[#B64336]/12 text-[var(--destructive)]"
          )}
        >
          {isCashIn ? (
            <Plus className="size-4" strokeWidth={2.5} />
          ) : (
            <Minus className="size-4" strokeWidth={2.5} />
          )}
        </div>

        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-[var(--foreground)]">
              {transaction.categoryName}
            </span>
            <Badge
              variant={isCashIn ? "success" : "destructive"}
              className="px-1.5 py-0.5 text-xs max-sm:sr-only"
            >
              {isCashIn ? "Cash In" : "Expense"}
            </Badge>
            {transaction.collectionMode === "consolidated" ? (
              <Badge variant="outline" className="px-1.5 py-0.5 text-xs">
                Consolidated
              </Badge>
            ) : null}
            {!isCashIn && transaction.receiptAttachment ? (
              <Badge
                variant="outline"
                className="gap-1 px-1.5 py-0.5 text-xs"
              >
                <ImageIcon className="size-2.5" aria-hidden="true" />
                <span>Receipt</span>
              </Badge>
            ) : null}
            {transaction.latestCorrectionRequest?.status === "pending" ? (
              <Badge variant="warning" className="px-1.5 py-0.5 text-xs">
                Correction Pending
              </Badge>
            ) : transaction.isCorrectedReplacement ||
              transaction.latestCorrectionRequest?.status === "corrected" ? (
              <Badge variant="outline" className="px-1.5 py-0.5 text-xs">
                Corrected
              </Badge>
            ) : transaction.latestCorrectionRequest?.status === "rejected" ? (
              <Badge variant="destructive" className="px-1.5 py-0.5 text-xs">
                Request Rejected
              </Badge>
            ) : null}
          </div>

          <p className="truncate text-xs text-[var(--foreground-secondary)]">
            {primaryLabel}
          </p>

          <p className="text-xs text-[var(--muted-foreground)]">
            {formatTimeIST(transaction.createdAt)} · {transaction.referenceCode}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="text-right">
          <AmountDisplay
            paise={transaction.amountPaise}
            tone={isCashIn ? "positive" : "negative"}
            showPlus={isCashIn}
            size="sm"
            className={isCashIn ? "" : undefined}
          />
          {!isCashIn ? (
            <span className="sr-only">Expense outflow</span>
          ) : (
            <span className="sr-only">Cash In inflow</span>
          )}
        </div>
        <ChevronRight
          className="size-4 text-[var(--muted-foreground)] transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
    </button>
  );
}
