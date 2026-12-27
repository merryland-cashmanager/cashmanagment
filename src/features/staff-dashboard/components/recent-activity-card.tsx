import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { StaffSafeTransaction } from "@/types";
import { TransactionListItem } from "./transaction-list-item";

export interface RecentActivityCardProps {
  transactions: readonly StaffSafeTransaction[];
  totalTodayCount: number;
  onSelectTransaction: (transactionId: string) => void;
}

export function RecentActivityCard({
  transactions,
  totalTodayCount,
  onSelectTransaction,
}: RecentActivityCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Recent Personal Activity</CardTitle>
            <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
              Your own current-day entries ({totalTodayCount} today)
            </p>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href="/staff/today">
              <span>View All</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {transactions.length === 0 ? (
          <EmptyState
            title="No transactions recorded today"
            description="Your current-day Cash In and Expense entries will appear here once recorded."
          />
        ) : (
          <div className="rounded-[14px] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-recessed-sm)]">
            {transactions.map((tx, index) => (
              <React.Fragment key={tx.id}>
                {index > 0 ? <Separator className="my-1" /> : null}
                <TransactionListItem
                  transaction={tx}
                  onSelect={onSelectTransaction}
                />
              </React.Fragment>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
