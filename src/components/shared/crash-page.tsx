"use client";

import { AlertTriangle } from "lucide-react";
import { MessagePage } from "@/components/shared/message-page";
import { Button } from "@/components/ui/button";

/** A full page load, unlike the router, so nothing broken stays in memory. */
function reloadFromHome() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}

/** The whole page stopped working. */
export function CrashPage({ retry }: { retry: () => void }) {
  return (
    <MessagePage
      icon={<AlertTriangle className="size-6" aria-hidden="true" />}
      tone="destructive"
      title="Something went wrong"
      description="CashTrack hit a problem. If you were saving something, check Today before entering it again."
    >
      <Button className="w-full" onClick={() => retry()}>
        Try again
      </Button>
      <Button variant="secondary" className="w-full" onClick={reloadFromHome}>
        Reload CashTrack
      </Button>
    </MessagePage>
  );
}
