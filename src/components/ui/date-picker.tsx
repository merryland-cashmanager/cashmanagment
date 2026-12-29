"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover } from "radix-ui";
import { IconButton } from "@/components/ui/icon-button";
import {
  addDaysToBusinessDate,
  formatBusinessDate,
  getCurrentBusinessDateIST,
  isValidBusinessDate,
} from "@shared/utils/dates";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthTitle = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function shiftMonth(month: string, delta: number): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** Days of a YYYY-MM month, with leading blanks so weeks start on Monday. */
function monthCells(month: string): (string | null)[] {
  const [year, index] = month.split("-").map(Number);
  const blanks = (new Date(Date.UTC(year, index - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length: count }, (_, day) => `${month}-${String(day + 1).padStart(2, "0")}`),
  ];
}

export interface DatePickerProps {
  id: string;
  /** Business date as YYYY-MM-DD, or empty. */
  value: string;
  onValueChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  placeholder?: string;
}

export function DatePicker({
  id,
  value,
  onValueChange,
  min,
  max,
  disabled,
  placeholder = "Choose a date",
}: DatePickerProps) {
  const today = getCurrentBusinessDateIST();
  const [open, setOpen] = React.useState(false);
  const [focusDate, setFocusDate] = React.useState(today);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const month = focusDate.slice(0, 7);

  const outOfRange = (date: string) =>
    Boolean((min && date < min) || (max && date > max));

  function handleOpenChange(next: boolean) {
    if (next) setFocusDate(isValidBusinessDate(value) ? value : max && max < today ? max : today);
    setOpen(next);
  }

  function moveFocus(date: string) {
    if (outOfRange(date)) return;
    setFocusDate(date);
    requestAnimationFrame(() =>
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)?.focus()
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          data-slot="select-trigger"
          data-value={value}
          className={cn(
            "flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-input)] border bg-[var(--surface)] px-3.5 text-sm shadow-[var(--shadow-raised-sm)]",
            "disabled:cursor-not-allowed disabled:bg-[var(--disabled-bg)] disabled:text-[var(--disabled-fg)] disabled:shadow-none",
            value ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
          )}
        >
          <span className="truncate">{value ? formatBusinessDate(value) : placeholder}</span>
          <CalendarDays className="size-4 shrink-0 text-[var(--foreground-secondary)]" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label="Choose a date"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            moveFocus(focusDate);
          }}
          className="z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-[16px] border border-white/70 bg-[var(--popover)] p-3 shadow-[var(--shadow-elevated)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <IconButton
              aria-label="Previous month"
              disabled={Boolean(min && `${month}-01` <= min)}
              onClick={() => setFocusDate(`${shiftMonth(month, -1)}-01`)}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <p aria-live="polite" className="text-sm font-semibold text-[var(--foreground)]">
              {monthTitle.format(new Date(`${month}-01T00:00:00Z`))}
            </p>
            <IconButton
              aria-label="Next month"
              disabled={Boolean(max && shiftMonth(month, 1) > max.slice(0, 7))}
              onClick={() => setFocusDate(`${shiftMonth(month, 1)}-01`)}
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
          <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs text-[var(--muted-foreground)]">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">{day}</span>
            ))}
          </div>
          <div
            ref={gridRef}
            className="grid grid-cols-7"
            onKeyDown={(event) => {
              const step = KEY_STEPS[event.key];
              if (!step) return;
              event.preventDefault();
              moveFocus(addDaysToBusinessDate(focusDate, step));
            }}
          >
            {monthCells(month).map((date, index) =>
              date ? (
                <button
                  key={date}
                  type="button"
                  data-date={date}
                  aria-label={formatBusinessDate(date)}
                  aria-pressed={date === value}
                  aria-current={date === today ? "date" : undefined}
                  disabled={outOfRange(date)}
                  tabIndex={date === focusDate ? 0 : -1}
                  style={{ minWidth: 0 }}
                  onClick={() => {
                    onValueChange(date);
                    setOpen(false);
                  }}
                  className={cn(
                    "tabular-nums-inr h-11 cursor-pointer rounded-[10px] text-sm text-[var(--foreground)] transition-colors hover:shadow-[var(--shadow-raised-sm)]",
                    "disabled:cursor-not-allowed disabled:text-[var(--disabled-fg)] disabled:opacity-50 disabled:hover:shadow-none",
                    date === today && "font-semibold text-[var(--primary)]",
                    date === value && "bg-[var(--primary)] text-white shadow-[var(--shadow-primary-raised)] hover:shadow-[var(--shadow-primary-hover)]"
                  )}
                >
                  {Number(date.slice(8))}
                </button>
              ) : (
                <span key={`blank-${index}`} />
              )
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
