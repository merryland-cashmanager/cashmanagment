"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui";
import { EntryDialog } from "./entry-dialog";
import type { Entry } from "./entry-meta";
import { EntryRow } from "./entry-row";

/** Entries in one card, each opening its details. */
export function EntryList({ entries }: { entries: readonly Entry[] }) {
  const [openEntry, setOpenEntry] = React.useState<string | null>(null);
  return (
    <>
      <Card>
        <CardContent className="divide-y divide-[var(--hairline)] p-2 sm:p-3">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} onSelect={setOpenEntry} />
          ))}
        </CardContent>
      </Card>
      <EntryDialog id={openEntry} onClose={() => setOpenEntry(null)} />
    </>
  );
}
