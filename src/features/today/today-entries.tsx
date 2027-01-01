"use client";

import * as React from "react";
import { AmountDisplay, EmptyState, Pick } from "@/components/shared";
import { Button, SearchInput, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import type { Entry } from "@/features/transactions/entry-meta";
import { EntryList } from "@/features/transactions/entry-list";
import { NO_FILTER, selectEntries, sumEntries, type EntryFilter } from "@/features/transactions/select-entries";

interface TodayEntriesProps {
  entries: readonly Entry[];
  types: readonly { value: Entry["type"]; label: string }[];
  /** For the owner, who sees everyone's. */
  people?: readonly { id: string; name: string }[];
  departments?: readonly { id: string; name: string }[];
  categories?: readonly { id: string; name: string; departmentId?: string }[];
}

/** Today's entries, with search, filters and totals of what is shown. */
export function TodayEntries({ entries, types, people = [], departments = [], categories = [] }: TodayEntriesProps) {
  const [filter, setFilter] = React.useState<EntryFilter>(NO_FILTER);
  const shown = selectEntries(entries, filter);
  const totals = sumEntries(shown);
  const change = (next: Partial<EntryFilter>) => setFilter((current) => ({ ...current, ...next }));

  if (entries.length === 0) return <EmptyState title="Nothing recorded today" description="Entries show here as soon as they are saved." />;
  return (
    <div className="space-y-4">
      <SearchInput aria-label="Search today" placeholder="Search" value={filter.query} onChange={(event) => change({ query: event.target.value })} onClear={() => change({ query: "" })} />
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
      <div className="grid gap-3 sm:grid-cols-3">
        {departments.length > 0 ? <Pick label="Department" all="All departments" value={filter.departmentId} options={departments} onChange={(departmentId) => change({ departmentId, categoryId: "all" })} /> : null}
        <Pick label="Category" all="All categories" value={filter.categoryId} options={categories.filter((item) => filter.departmentId === "all" || item.departmentId === filter.departmentId)} onChange={(categoryId) => change({ categoryId })} />
        {people.length > 0 ? <Pick label="Person" all="Everyone" value={filter.person} options={people} onChange={(person) => change({ person })} /> : null}
      </div>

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
