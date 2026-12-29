"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchInputProps
  extends Omit<React.ComponentProps<"input">, "type"> {
  elevation?: "raised" | "recessed";
  onClear?: () => void;
}

export function SearchInput({
  className,
  elevation = "recessed",
  value,
  onClear,
  placeholder = "Search...",
  ...props
}: SearchInputProps) {
  const hasValue =
    typeof value === "string"
      ? value.length > 0
      : typeof value === "number"
        ? true
        : false;

  return (
    <div
      className={cn(
        "relative flex h-11 w-full items-center rounded-[14px] bg-[var(--surface)] transition-[box-shadow] duration-150",
        elevation === "raised"
          ? "border border-white/55 shadow-[var(--shadow-raised)] focus-within:shadow-[var(--shadow-hover)]"
          : "border border-white/40 shadow-[var(--shadow-recessed)]",
        "focus-within:ring-2 focus-within:ring-[var(--ring)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--background)]",
        className
      )}
    >
      <Search
        className="pointer-events-none ml-3.5 size-4 shrink-0 text-[var(--foreground-secondary)]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        className={cn(
          "h-full w-full min-w-0 bg-transparent px-3 text-sm text-[var(--foreground)]",
          "placeholder:text-[var(--muted-foreground)] focus:outline-none",
          "[&::-webkit-search-cancel-button]:hidden"
        )}
        {...props}
      />
      {hasValue && onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="mr-2 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--foreground-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
