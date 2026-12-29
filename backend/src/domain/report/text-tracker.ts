import { sanitizePdfText } from "@shared/utils/report-options";

/** Notices text the PDF font can't draw, so the report can say so. */
export function createTextTracker() {
  let unsupported = false;
  return {
    track: (value?: string | null) => {
      if (value && sanitizePdfText(value).hadUnsupported) unsupported = true;
    },
    hasUnsupported: () => unsupported,
  };
}

export type TextTracker = ReturnType<typeof createTextTracker>;
