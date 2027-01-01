"use client";

import * as React from "react";
import Link from "next/link";
import { HandCoins, Lock, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DepartmentCode } from "@shared/types/auth";
import type { AssignedCategorySummary } from "@shared/types/catalog";
import type { ClosingStatus } from "@shared/types/closing";

export interface QuickActionsRowProps {
  departmentCode?: DepartmentCode | null;
  departmentName?: string | null;
  categories?: readonly AssignedCategorySummary[];
  closingStatus?: ClosingStatus;
}

export function QuickActionsRow({
  closingStatus = "open",
}: QuickActionsRowProps) {
  const isBlocked = closingStatus !== "open";

  return (
    <section aria-label="Quick actions" className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {isBlocked ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled
            aria-describedby="staff-closing-blocked-note"
            className="w-full"
          >
            <Lock className="size-4" aria-hidden="true" />
            <span>Cash In</span>
          </Button>
        ) : (
          <Button asChild variant="primary" size="lg" className="w-full">
            <Link href="/staff/cash-in">
              <Plus className="size-4" aria-hidden="true" />
              <span>Cash In</span>
            </Link>
          </Button>
        )}

        {isBlocked ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled
            aria-describedby="staff-closing-blocked-note"
            className="w-full"
          >
            <Lock className="size-4" aria-hidden="true" />
            <span>Expense</span>
          </Button>
        ) : (
          <Button
            asChild
            variant="secondary"
            size="lg"
            className="w-full text-[var(--destructive)]"
          >
            <Link href="/staff/expense">
              <Minus className="size-4" aria-hidden="true" />
              <span>Expense</span>
            </Link>
          </Button>
        )}

        <Button
          variant="outline"
          size="lg"
          disabled
          aria-describedby="staff-handover-policy-note"
          className="col-span-2 w-full"
        >
          <HandCoins className="size-4" aria-hidden="true" />
          <span>Handover (Admin Only)</span>
        </Button>
      </div>

      {isBlocked ? (
        <p
          id="staff-closing-blocked-note"
          role="status"
          className="text-xs font-medium text-[var(--warning)]"
        >
          {closingStatus === "locked"
            ? "Cash In and Expense entry are disabled because today's closing is locked."
            : "Cash In and Expense entry are paused while today's daily closing is under Admin review."}
        </p>
      ) : null}

      <p
        id="staff-handover-policy-note"
        className="text-xs text-[var(--muted-foreground)]"
      >
        Physical cash handover can only be initiated and confirmed by the Owner /
        Admin.
      </p>
    </section>
  );
}
