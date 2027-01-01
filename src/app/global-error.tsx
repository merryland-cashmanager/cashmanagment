"use client";

import { CrashPage } from "@/components/shared/crash-page";
import "./globals.css";

/** Replaces the root layout when that itself fails, so it brings its own document. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="h-full antialiased">
      {/* The app's font is loaded by the layout that just failed. */}
      <body
        className="min-h-full bg-[var(--background)] text-[var(--foreground)]"
        style={{ fontFamily: "system-ui, sans-serif" }}
      >
        <title>Something went wrong · CashTrack</title>
        <CrashPage retry={retry} />
      </body>
    </html>
  );
}
