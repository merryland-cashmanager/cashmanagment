import * as React from "react";

/** Save row that stays above the phone navigation while a long form scrolls. */
export function FormActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-5 -mb-5 grid rounded-b-[var(--radius-card)] grid-cols-[auto_1fr] gap-3 border-t border-[var(--hairline)] bg-[var(--card)] px-5 py-3 sm:-mx-6 sm:-mb-6 sm:flex sm:justify-end sm:px-6 sm:pb-6 lg:static lg:mb-0 lg:border-0 lg:pb-0">
      {children}
    </div>
  );
}
