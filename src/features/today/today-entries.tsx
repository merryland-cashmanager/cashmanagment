"use client";

import * as React from "react";
import { AmountDisplay, EmptyState } from "@/components/shared";
import { Button, SearchInput, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import type { Entry } from "@/features/transactions/entry-meta";
import { EntryList } from "@/features/transactions/entry-list";
import { NO_FILTER, selectEntries, sumEntries, type EntryFilter } from "@/features/transactions/select-entries";

interface TodayEntriesProps {
  entries: readonly Entry[];
  types: readonly { value: Entry["type"]; label: string }[];
  /** For the owner, who sees everyone's. */
  people?: readonly { id: string; name: string }[];
}

/** Today's entries, with search, filters and totals of what is shown. */
export function TodayEntries({ entries, types, people = [] }: TodayEntriesProps) {
  const [filter, setFilter] = React.useState<EntryFilter>(NO_FILTER);
  const shown = selectEntries(entries, filter);
  const totals = sumEntries(shown);
  const change = (next: Partial<EntryFilter>) => setFilter((current) => ({ ...current, ...next }));

  if (entries.length === 0) return <EmptyState title="Nothing recorded today" description="Entries show here as soon as they are saved." />;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput aria-label="Search today" placeholder="Name, purpose or reference" value={filter.query} onChange={(event) => change({ query: event.target.value })} onClear={() => change({ query: "" })} />
        {people.length > 1 ? (
          <Select value={filter.person} onValueChange={(person) => change({ person })}>
            <SelectTrigger aria-label="Person" className="sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              {people.map((person) => (
                <SelectItem key={person.id} value={person.id}>
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      <Tabs filter value={filter.type} onValueChange={(type) => change({ type: type as EntryFilter["type"] })}>
        <TabsList aria-label="Kind of entry">
          <TabsTrigger value="all">All</TabsTrigger>
          {types.map((type) => (
            <TabsTrigger key={type.value} value={type.value}>
              {type.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <dl className="flex flex-wrap gap-x-8 gap-y-2" aria-live="polite">
        {types
          .filter((type) => (filter.type === "all" || filter.type === type.value) && (totals[type.value] !== 0 || type.value !== "adjustment"))
          .map((type) => (
            <div key={type.value}>
              <dt className="text-xs text-[var(--foreground-secondary)]">{type.label}</dt>
              <dd>
                <AmountDisplay paise={totals[type.value]} size="md" />
              </dd>
            </div>
          ))}
      </dl>

      {shown.length > 0 ? (
        <EntryList entries={shown} />
      ) : (
        <EmptyState
          title="Nothing matches"
          description="Try another word or kind of entry."
          action={
            <Button variant="secondary" onClick={() => setFilter(NO_FILTER)}>
              Show all
            </Button>
          }
        />
      )}
    </div>
  );
}
