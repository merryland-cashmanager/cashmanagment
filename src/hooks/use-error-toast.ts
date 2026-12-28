"use client";

import * as React from "react";
import { toast } from "@/stores/toast-store";

/** Raises a toast each time an action error appears. The inline message stays for detail. */
export function useErrorToast(title: string, message: string | null | undefined) {
  React.useEffect(() => {
    if (message) toast({ title, description: message, variant: "destructive" });
  }, [title, message]);
}
