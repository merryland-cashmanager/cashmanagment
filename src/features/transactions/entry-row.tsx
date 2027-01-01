import * as React from "react";
import { ChevronRight } from "lucide-react";
import { AmountDisplay } from "@/components/shared";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { formatTimeIST } from "@shared/utils/dates";
import { ENTRY_META, cashEffect, entryState, entrySubject, entryTitle, type Entry } from "./entry-meta";

/** One entry in a list. Opens its details. */
export function EntryRow({ entry, onSelect }: { entry: Entry; onSelect: (id: string) => void }) {
  const { icon: Icon, iconClass, label } = ENTRY_META[entry.type];
  const state = entryState(entry);
  const effect = cashEffect(entry);
  const subject = entrySubject(entry);
  const crossedOut = "actorName" in entry && entry.effectiveStatus === "superseded";
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.id)}
      className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-white/45 active:bg-white/60 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
    >
      <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-[10px] shadow-[var(--shadow-raised-sm)]", iconClass)}>
        <Icon className="size-4.5" strokeWidth={2.25} />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-sm font-semibold break-words text-[var(--foreground)]">{entryTitle(entry)}</span>
          {entryTitle(entry) === label ? null : <span className="sr-only">{label}</span>}
          {state ? <Badge variant={state.variant}>{state.label}</Badge> : null}
        </span>
        {subject ? <span className="block truncate text-sm text-[var(--foreground-secondary)]">{subject}</span> : null}
        <span className="block truncate text-xs text-[var(--muted-foreground)]">
          {formatTimeIST(entry.createdAt)}
          {"actorName" in entry ? ` · ${entry.actorName}` : ""} · {entry.referenceCode}
        </span>
      </span>
      <AmountDisplay paise={effect} showPlus tone={effect > 0 ? "positive" : entry.type === "expense" ? "negative" : "default"} size="sm" className={cn("shrink-0 font-semibold", crossedOut && "line-through opacity-60")} />
      <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)] max-sm:hidden" aria-hidden="true" />
    </button>
  );
}
