import * as React from "react";
import { AmountDisplay } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";

export interface FlowSummaryRow {
  id: string;
  name: string;
  note?: string;
  cashInPaise: number;
  expensePaise: number;
}

/** Cash in and expenses per department or person, side by side. */
export function FlowSummaryCard({
  title,
  testId,
  rows,
}: {
  title: string;
  testId: string;
  rows: readonly FlowSummaryRow[];
}) {
  return (
    <Card data-testid={testId}>
      <CardContent className="p-5">
        <table className="w-full text-left text-sm">
          <caption className="pb-2 text-left text-base font-semibold text-[var(--foreground)]">
            {title}
          </caption>
          <thead className="text-xs text-[var(--muted-foreground)]">
            <tr>
              <th scope="col" className="font-normal">
                <span className="sr-only">Name</span>
              </th>
              <th scope="col" className="pb-1 text-right font-normal">Cash in</th>
              <th scope="col" className="pb-1 pl-3 text-right font-normal">Expenses</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="py-2.5 pr-2 font-medium text-[var(--foreground)]">
                  {row.name}
                  {row.note ? (
                    <span className="block text-xs font-normal text-[var(--muted-foreground)]">
                      {row.note}
                    </span>
                  ) : null}
                </th>
                <td className="py-2.5 text-right align-top">
                  <AmountDisplay paise={row.cashInPaise} tone={row.cashInPaise ? "positive" : "muted"} size="sm" />
                </td>
                <td className="py-2.5 pl-3 text-right align-top">
                  <AmountDisplay paise={row.expensePaise} tone={row.expensePaise ? "negative" : "muted"} size="sm" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
