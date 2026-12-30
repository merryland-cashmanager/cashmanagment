"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ignoreToastClick } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetPortal = DialogPrimitive.Portal;

export function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-[#26332D]/30 backdrop-blur-[2px]",
        className
      )}
      {...props}
    />
  );
}

const sheetVariants = cva(
  "fixed z-50 overflow-y-auto flex flex-col bg-[var(--surface)] p-5 shadow-[var(--shadow-overlay)] outline-none",
  {
    variants: {
      side: {
        left: "inset-y-0 left-0 h-full w-72 max-w-[85vw] rounded-r-[20px] border-r border-white/70",
        right:
          "inset-y-0 right-0 h-full w-80 max-w-[85vw] rounded-l-[20px] border-l border-white/70",
        bottom:
          "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-[22px] border-t border-white/70 pb-[calc(1.25rem+env(safe-area-inset-bottom))]",
        top: "inset-x-0 top-0 max-h-[85dvh] rounded-b-[22px] border-b border-white/70",
      },
    },
    defaultVariants: {
      side: "left",
    },
  }
);

export function SheetContent({
  side = "left",
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> &
  VariantProps<typeof sheetVariants>) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        onInteractOutside={ignoreToastClick}
        className={cn(sheetVariants({ side }), className)}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close navigation panel"
          className="absolute top-4 right-4 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)] transition-shadow hover:text-[var(--foreground)] active:shadow-[var(--shadow-pressed)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </SheetPortal>
  );
}

export function SheetHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1 pr-10", className)}
      {...props}
    />
  );
}

export function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "text-base font-semibold text-[var(--foreground)]",
        className
      )}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-xs text-[var(--foreground-secondary)]", className)}
      {...props}
    />
  );
}
