import { notFound } from "next/navigation";
import { DesignSystemShowcase } from "@/features/design-system/design-system-showcase";

export default function DesignSystemPreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <DesignSystemShowcase />;
}
