"use client";

import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

// Filters update the surrounding view. Only real tab panels have aria-controls.
const FilterContext = React.createContext<Pick<React.ComponentProps<typeof TabsPrimitive.Root>, "value" | "onValueChange"> | null>(null);

export function Tabs({
  filter = false,
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & { filter?: boolean }) {
  if (filter) {
    return (
      <FilterContext.Provider value={{value: props.value, onValueChange: props.onValueChange}}>
        <div data-slot="tabs" className={cn("flex flex-col gap-3", className)}>{props.children}</div>
      </FilterContext.Provider>
    );
  }
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  );
}

export function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  const filters = React.useContext(FilterContext);
  const List = filters ? "div" : TabsPrimitive.List;
  return (
    <List
      {...(filters ? {role: "group"} : {})}
      data-slot="tabs-list"
      className={cn(
        "inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-[14px] bg-[var(--surface)] p-1.5",
        "border border-white/40 shadow-[var(--shadow-recessed)]",
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const filters = React.useContext(FilterContext);
  const Trigger = filters ? "button" : TabsPrimitive.Trigger;
  const selected = filters?.value === props.value;
  return (
    <Trigger
      {...(filters ? {
        type: "button" as const,
        "aria-pressed": selected,
        "data-state": selected ? "active" : "inactive",
        onClick: () => filters.onValueChange?.(props.value)
      } : {})}
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-sm font-medium whitespace-normal select-none",
        "text-[var(--foreground-secondary)] transition-[box-shadow,background-color,color] duration-150 ease-out",
        "hover:text-[var(--foreground)]",
        "data-[state=active]:bg-[var(--surface)] data-[state=active]:text-[var(--primary)] data-[state=active]:font-semibold",
        "data-[state=active]:shadow-[var(--shadow-raised-sm)] data-[state=active]:border data-[state=active]:border-white/70",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1",
        "disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-[14px]",
        className
      )}
      {...props}
    />
  );
}
