"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToastStore, type ToastVariant } from "@/stores/toast-store";

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: React.ComponentType<{ className?: string }> }
> = {
  default: {
    container: "border-white/60 bg-[var(--card)] text-[var(--foreground)]",
    icon: Info,
  },
  success: {
    container: "border-[#1F6D47]/30 bg-[var(--success-soft)] text-[var(--foreground)]",
    icon: CheckCircle2,
  },
  warning: {
    container: "border-[#855312]/30 bg-[var(--warning-soft)] text-[var(--foreground)]",
    icon: AlertTriangle,
  },
  destructive: {
    container: "border-[#B64336]/30 bg-[var(--destructive-soft)] text-[var(--foreground)]",
    icon: XCircle,
  },
};

const ICON_COLOR: Record<ToastVariant, string> = {
  default: "text-[var(--primary)]",
  success: "text-[var(--success)]",
  warning: "text-[var(--warning)]",
  destructive: "text-[var(--destructive)]",
};

/** Closing a message isn't a click outside the dialog, which would throw away what was typed. */
export function ignoreToastClick(event: Event) {
  if (event.target instanceof Element && event.target.closest("[data-toaster]")) event.preventDefault();
}

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismissToast = useToastStore((state) => state.dismissToast);

  React.useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((item) =>
      window.setTimeout(() => dismissToast(item.id), 5000)
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [toasts, dismissToast]);

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      data-toaster=""
      aria-live="polite"
      aria-label="Notifications"
      /* Over the header: below it is the page title, and at the bottom is the Save row. */
      className="pointer-events-none fixed top-[calc(0.5rem+env(safe-area-inset-top))] right-3 z-60 flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 lg:right-8"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        const Icon = style.icon;
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              "pointer-events-auto flex items-start gap-3 animate-[toast-in_160ms_var(--ease)] rounded-[16px] border p-3 shadow-[var(--shadow-elevated)]",
              style.container
            )}
          >
            <Icon
              className={cn("mt-0.5 size-5 shrink-0", ICON_COLOR[item.variant])}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                  {item.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className="inline-flex size-11 -my-2 -mr-2 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--foreground-secondary)] hover:bg-black/5 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
