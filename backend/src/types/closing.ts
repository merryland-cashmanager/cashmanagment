import type { UserRole } from "@shared/types/auth";

/** One physical count. A recount adds another. */
export interface SubmissionRecord {
  revisionNumber: number;
  submittedById: string;
  submittedByName: string;
  submittedByRole: UserRole;
  submittedAt: string;
  openingPaise: number;
  cashInPaise: number;
  expensePaise: number;
  handoverPaise: number;
  expectedPaise: number;
  countedPaise: number;
  remarks: string | null;
  recount: { requestedById: string; requestedByName: string; requestedAt: string; reason: string } | null;
}

export interface ClosingRecord {
  id: string;
  businessDate: string;
  status: "open" | "submitted" | "locked";
  version: number;
  /** Written once, when the day is locked. */
  locked: {
    openingPaise: number;
    expectedPaise: number;
    verifiedCountPaise: number;
    adjustmentPaise: number;
    adjustmentReason: string | null;
    countOverrideReason: string | null;
    verifiedById: string;
    verifiedByName: string;
    verifiedAt: string;
  } | null;
  /** Oldest first. */
  submissions: SubmissionRecord[];
}
