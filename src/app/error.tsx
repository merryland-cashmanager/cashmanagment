"use client";

import { CrashPage } from "@/components/shared/crash-page";

export default function RootError({ retry }: { error: unknown; retry: () => void }) {
  return <CrashPage retry={retry} />;
}
