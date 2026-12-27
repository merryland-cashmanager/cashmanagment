"use client";

import * as React from "react";
import {
  ChevronRight,
  HandCoins,
  Image as ImageIcon,
  Minus,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { AmountDisplay } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { getAdminTransactionPrimaryLabel } from "@/features/admin-dashboard/selectors/admin-selectors";
import { formatTimeIST } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AdminSafeTransaction } from "@/types";

export interface AdminTransactionListItemProps {
  transaction: AdminSafeTransaction;
  onSelect: (transactionId: string) => void;
}

const TYPE_META = {
  cash_in: {
    label: "Cash In",
    variant: "success" as const,
    iconBg: "bg-[#1F6D47]/12 text-[var(--success)]",
    tone: "positive" as const,
    showPlus: true,
    Icon: Plus,
  },
  expense: {
    label: "Expense",
    variant: "destructive" as const,
    iconBg: "bg-[#B64336]/12 text-[var(--destructive)]",
    tone: "negative" as const,
    showPlus: false,
    Icon: Minus,
  },
  handover: {
    label: "Handover",
    variant: "warning" as const,
    iconBg: "bg-[#855312]/12 text-[var(--warning)]",
    tone: "negative" as const,
    showPlus: false,
    Icon: HandCoins,
  },
  adjustment: {
    label: "Adjustment",
    variant: "outline" as const,
    iconBg: "bg-[var(--surface-subtle)] text-[var(--foreground)]",
    tone: "default" as const,
    showPlus: false,
    Icon: SlidersHorizontal,
  },
};

export function AdminTransactionListItem({
  transaction,
  onSelect,
}: AdminTransactionListItemProps) {
  const meta = TYPE_META[transaction.type];
  const Icon = meta.Icon;
  const primaryLabel = getAdminTransactionPrimaryLabel(transaction);
  const amountTone =
    transaction.entryRole === "reversal"
      ? transaction.amountPaise >= 0
        ? ("positive" as const)
        : ("negative" as const)
      : transaction.type === "adjustment"
        ? transaction.amountPaise >= 0
          ? ("positive" as const)
          : ("negative" as const)
        : meta.tone;
  const showPlus =
    transaction.entryRole === "reversal"
      ? transaction.amountPaise > 0
      : meta.showPlus ||
        (transaction.type === "adjustment" && transaction.amountPaise > 0);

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
            meta.iconBg
          )}
        >
          <Icon className="size-4" strokeWidth={2.25} />
        </div>

        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-[var(--foreground)]">
              {transaction.categoryName}
            </span>
            <Badge variant={meta.variant} className="px-1.5 py-0.5 text-[10px]">
              {meta.label}
            </Badge>
            {transaction.isProvisionalCategory ? (
              <Badge variant="warning" className="px-1.5 py-0.5 text-[10px]">
                Provisional
              </Badge>
            ) : null}
            {transaction.collectionMode === "consolidated" ? (
              <Badge variant="outline" className="px-1.5 py-0.5 text-[10px]">
                Consolidated
              </Badge>
            ) : null}
            {transaction.type === "expense" && transaction.receiptAttachment ? (
              <Badge
                variant="outline"
                className="gap-1 px-1.5 py-0.5 text-[10px]"
              >
                <ImageIcon className="size-2.5" aria-hidden="true" />
                <span>Receipt</span>
              </Badge>
            ) : null}
            {transaction.effectiveStatus === "superseded" ? (
              <Badge variant="outline" className="px-1.5 py-0.5 text-[10px]">
                Superseded
              </Badge>
            ) : transaction.entryRole === "reversal" ? (
              <Badge variant="warning" className="px-1.5 py-0.5 text-[10px]">
                Reversal
              </Badge>
            ) : transaction.entryRole === "replacement" ? (
              <Badge variant="success" className="px-1.5 py-0.5 text-[10px]">
                Corrected Version
              </Badge>
            ) : null}
            {transaction.pendingCorrectionRequestId ? (
              <Badge variant="warning" className="px-1.5 py-0.5 text-[10px]">
                Correction Requested
              </Badge>
            ) : null}
          </div>

          <p className="truncate text-xs text-[var(--foreground-secondary)]">
            {primaryLabel}
          </p>

          <p className="truncate text-[11px] text-[var(--muted-foreground)]">
            {transaction.actorName} · {transaction.departmentName} ·{" "}
            {formatTimeIST(transaction.createdAt)} IST ·{" "}
            <span className="font-mono">{transaction.referenceCode}</span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <AmountDisplay
          paise={transaction.amountPaise}
          tone={amountTone}
          showPlus={showPlus}
          size="sm"
        />
        <ChevronRight
          className="size-4 text-[var(--muted-foreground)] transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
    </button>
  );
}
