"use client";

import { useSyncExternalStore } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";
import { toast } from "@/stores";

const key = "cashtrack:demo:admin-device-preference:v1";
const changed = "cashtrack:device-preference";
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(changed, refresh);
  };
}
function read() {
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return null;
  }
}

export function DevicePreference() {
  const enabled = useSyncExternalStore(subscribe, read, () => null);
  const [failed, setFailed] = useState(false);
  function change(next: boolean) {
    try {
      localStorage.setItem(key, next ? "on" : "off");
      window.dispatchEvent(new Event(changed));
      setFailed(false);
      toast({ variant: "success", title: "Preference saved", description: next ? "Alerts: on" : "Alerts: off" });
    } catch {
      setFailed(true);
    }
  }
  return (
    <Card className="mt-5">
      <CardContent className="space-y-2 p-5">
        <h2 className="font-semibold">Phone alerts</h2>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
          Turn on alerts for this browser
          <Switch checked={enabled === true} disabled={enabled === null} onCheckedChange={change} aria-describedby="device-note" />
        </label>
        <p id="device-note" className="text-sm text-[var(--foreground-secondary)]">
          Phone alerts are not available yet. This only saves your choice in this browser.
          Alerts still appear in Notifications.
        </p>
        {failed || enabled === null ? (
          <p role="alert" className="text-sm text-[var(--destructive)]">Preference unavailable. Check browser storage and retry.</p>
        ) : <p role="status" className="text-sm">Your choice: {enabled ? "on" : "off"}.</p>}
      </CardContent>
    </Card>
  );
}
