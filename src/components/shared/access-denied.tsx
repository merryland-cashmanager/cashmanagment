import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { MessagePage } from "@/components/shared/message-page";
import { Button } from "@/components/ui/button";

export interface AccessDeniedProps {
  title?: string;
  description?: string;
  returnHref: string;
  returnLabel: string;
}

export function AccessDenied({
  title = "Access restricted",
  description = "Your account does not have permission to open this area.",
  returnHref,
  returnLabel,
}: AccessDeniedProps) {
  return (
    <MessagePage
      icon={<ShieldOff className="size-6" aria-hidden="true" />}
      tone="destructive"
      title={title}
      description={description}
    >
      <Button asChild className="w-full">
        <Link href={returnHref}>{returnLabel}</Link>
      </Button>
    </MessagePage>
  );
}
