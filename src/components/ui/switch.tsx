"use client";

import * as React from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-[32px] w-[56px] shrink-0 cursor-pointer items-center rounded-full p-[3px]",
        "border border-white/55 transition-[background-color,box-shadow] duration-150 ease-out",
        "data-[state=unchecked]:bg-[var(--surface)] data-[state=unchecked]:shadow-[var(--shadow-switch-track-off)]",
        "data-[state=checked]:bg-[var(--primary)] data-[state=checked]:shadow-[var(--shadow-switch-track-on)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block size-[24px] rounded-full bg-[var(--surface)]",
          "shadow-[var(--shadow-knob-thumb)] transition-transform duration-150 ease-out",
          "data-[state=unchecked]:translate-x-0 data-[state=checked]:translate-x-[24px]"
        )}
      />
    </SwitchPrimitive.Root>
  );
}
