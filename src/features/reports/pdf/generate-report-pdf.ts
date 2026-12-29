import { pdf } from "@react-pdf/renderer";
import type { ReportData } from "@shared/types/report";
import {
  createReportPdfElement,
  ensureReportPdfFontRegistered,
} from "./report-pdf-document";

export async function generateReportPdfBlob(report: ReportData): Promise<Blob> {
  ensureReportPdfFontRegistered();
  const instance = pdf(createReportPdfElement(report));
  const blob = await instance.toBlob();
  if (!blob || blob.size === 0) {
    throw new Error("Generated PDF document was empty.");
  }
  return blob;
}

export function triggerBrowserPdfDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
    }
  } finally {
    // Allow browser download manager time to consume the blob URL before revoking
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 10_000);
  }
}
