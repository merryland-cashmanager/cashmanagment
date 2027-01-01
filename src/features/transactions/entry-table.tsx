import { Eye } from "lucide-react";
import { AmountDisplay } from "@/components/shared";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { ENTRY_META, cashEffect, entryState, entrySubject } from "./entry-meta";

const KIND = { cash_in: "success", expense: "destructive", handover: "warning", adjustment: "outline" } as const;

/** Entries in columns, for a computer. */
export function EntryTable({ entries, onSelect }: { entries: readonly AdminSafeTransaction[]; onSelect: (id: string) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-xs text-[var(--muted-foreground)]">
            <th scope="col" className="py-2.5 pr-3 font-semibold">Reference and day</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Kind</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Details</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Saved by</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Amount</th>
            <th scope="col" className="py-2.5 pl-3">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--hairline)]">
          {entries.map((entry) => {
            const state = entryState(entry);
            const effect = cashEffect(entry);
            const replaced = entry.effectiveStatus === "superseded";
            return (
              <tr key={entry.id} className="align-top transition-colors duration-150 hover:bg-white/45">
                <td className="py-3 pr-3">
                  <p className="font-semibold whitespace-nowrap text-[var(--foreground)]">{entry.referenceCode}</p>
                  <p className="text-xs whitespace-nowrap text-[var(--foreground-secondary)]">{formatBusinessDate(entry.businessDate)}</p>
                  <p className="text-xs text-[var(--muted-foreground)]">Saved {formatDateTimeIST(entry.createdAt)}</p>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={KIND[entry.type]}>{ENTRY_META[entry.type].label}</Badge>
                    {state ? <Badge variant={state.variant}>{state.label}</Badge> : null}
                  </div>
                </td>
                <td className="max-w-xs px-3 py-3">
                  {entry.type === "cash_in" || entry.type === "expense" ? (
                    <p className="font-medium break-words text-[var(--foreground)]">
                      {entry.categoryName} · {entry.departmentName}
                    </p>
                  ) : null}
                  <p className="break-words text-[var(--foreground-secondary)]">{entrySubject(entry)}</p>
                </td>
                <td className="px-3 py-3 break-words text-[var(--foreground)]">{entry.actorName}</td>
                <td className="px-3 py-3 text-right">
                  <AmountDisplay paise={effect} showPlus size="sm" tone={effect > 0 ? "positive" : entry.type === "expense" ? "negative" : "default"} className={cn("font-semibold", replaced && "line-through opacity-60")} />
                </td>
                <td className="py-2 pl-3 text-right">
                  <Button variant="secondary" size="sm" aria-label={`Open ${entry.referenceCode}`} onClick={() => onSelect(entry.id)}>
                    <Eye aria-hidden="true" />
                    <span>Open</span>
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
