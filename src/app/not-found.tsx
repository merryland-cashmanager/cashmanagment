import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { MessagePage } from "@/components/shared/message-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found · CashTrack" };

export default function NotFound() {
  return (
    <MessagePage
      icon={<SearchX className="size-6" aria-hidden="true" />}
      title="Page not found"
      description="This address doesn't exist in CashTrack. Check the link, or go back to your home screen."
    >
      <Button asChild className="w-full">
        <Link href="/">Go to home</Link>
      </Button>
    </MessagePage>
  );
}
