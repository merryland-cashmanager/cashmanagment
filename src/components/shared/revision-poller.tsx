"use client";

import * as React from "react";
import { callApi, DATA_CHANGED_EVENT } from "@/services/http-client";

const INTERVAL = 30_000;

/** Learns about other people's changes: every 30 seconds while the page is visible, and when it is returned to. */
export function RevisionPoller() {
  React.useEffect(() => {
    let seen: string | null = null;
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      const result = await callApi<unknown>("GET", "/api/revision");
      if (stopped || !result.ok) return;
      const next = JSON.stringify(result.data);
      const changed = seen !== null && seen !== next;
      seen = next;
      if (changed) window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
    }
    // The screens already refresh after this page's own save; only take note of the new state.
    function onChange(event: Event) {
      if ((event as CustomEvent).detail !== "write") return;
      seen = null;
      void check();
    }
    const wake = () => void check();
    wake();
    const timer = window.setInterval(wake, INTERVAL);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener(DATA_CHANGED_EVENT, onChange);
    };
  }, []);
  return null;
}
