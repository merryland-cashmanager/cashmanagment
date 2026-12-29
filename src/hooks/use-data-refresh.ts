"use client";

import * as React from "react";
import { DATA_CHANGED_EVENT } from "@/services/http-client";

/** Runs `refresh` whenever saved data changes, from this page or anyone else's. */
export function useDataRefresh(refresh: () => void): void {
  const latest = React.useRef(refresh);
  React.useEffect(() => {
    latest.current = refresh;
  });
  React.useEffect(() => {
    const handle = () => latest.current();
    window.addEventListener(DATA_CHANGED_EVENT, handle);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handle);
  }, []);
}
