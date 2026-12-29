"use client";

import * as React from "react";
import { ListFilter, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";

export interface FilterPanelProps {
  searchId: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  /** How many filters differ from their default, shown on the phone button. */
  activeCount: number;
  summary: React.ReactNode;
  onClear: () => void;
  children: React.ReactNode;
}

/** Search stays in view; on phones the other filters wait behind one button. */
export function FilterPanel({
  searchId,
  searchLabel,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  activeCount,
  summary,
  onClear,
  children,
}: FilterPanelProps) {
  const [open, setOpen] = React.useState(false);
  const panelId = `${searchId}-filters`;

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex gap-3">
          <SearchInput
            id={searchId}
            aria-label={searchLabel}
            elevation="recessed"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            onClear={() => onSearchChange("")}
            placeholder={searchPlaceholder}
          />
          <Button
            variant={open || activeCount > 0 ? "selected" : "secondary"}
            className="px-4 sm:hidden"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            <ListFilter aria-hidden="true" />
            <span>Filters{activeCount > 0 ? ` (${activeCount})` : ""}</span>
          </Button>
        </div>

        <div id={panelId} className={cn("space-y-4", !open && "max-sm:hidden")}>
          {children}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-secondary)]">
          <span>{summary}</span>
          {activeCount > 0 || searchValue ? (
            <Button variant="ghost" size="sm" onClick={onClear}>
              <RotateCcw aria-hidden="true" />
              <span>Clear Filters</span>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
