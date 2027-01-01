"use client";

import { ErrorState } from "@/components/shared/error-state";

/** Shown inside the shell, so the menu still works. */
export default function ScreenError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState
      title="This screen stopped working"
      description="If you were saving something, check Today before entering it again."
      onRetry={retry}
    />
  );
}
