"use client";

import * as React from "react";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";

/**
 * Tracks the current Asia/Kolkata (IST) business date and refreshes when the tab
 * regains focus or crosses Indian midnight.
 */
export function useIstBusinessDate(): string {
  const [businessDate, setBusinessDate] = React.useState<string>(() =>
    getCurrentBusinessDateIST()
  );

  React.useEffect(() => {
    function syncBusinessDate() {
      const nextDate = getCurrentBusinessDateIST();
      setBusinessDate((prev) => (prev === nextDate ? prev : nextDate));
    }

    syncBusinessDate();
    const intervalId = window.setInterval(syncBusinessDate, 30_000);
    window.addEventListener("focus", syncBusinessDate);
    document.addEventListener("visibilitychange", syncBusinessDate);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncBusinessDate);
      document.removeEventListener("visibilitychange", syncBusinessDate);
    };
  }, []);

  return businessDate;
}
