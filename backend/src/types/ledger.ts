import type {
  CollectionMode,
  CorrectionRequestStatus,
  HandoverSourceType,
  ReceiptMimeType,
  TransactionEntryRole,
  TransactionType,
} from "@shared/types/transaction";

/** One day that isn't locked yet, with its live numbers. */
export interface DayBalance {
  businessDate: string;
  status: "open" | "submitted";
  openingPaise: number;
  cashInPaise: number;
  expensePaise: number;
  handoverPaise: number;
  expectedPaise: number;
}

/** What the first day that isn't locked starts with, and which day that can be. */
export interface CarryForward {
  paise: number;
  firstOpenDate: string;
}

export type ReferencePrefix = "CT-IN" | "CT-EX" | "CT-HO" | "CT-ADJ" | "CT-REV" | "CT-RP" | "CT-CR" | "CT-COR";

export interface NewTransaction {
  referenceCode: string;
  businessDate: string;
  recordedAt: Date;
  type: TransactionType;
  entryRole?: TransactionEntryRole;
  amountPaise: number;
  correctsTransactionId?: string | null;
  actorId: string;
  recordedById: string;
  actorName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  collectionMode?: CollectionMode | null;
  customerName?: string | null;
  consolidatedReference?: string | null;
  salesCount?: number | null;
  purpose?: string | null;
  recipient?: string | null;
  receiptId?: string | null;
  handoverSourceType?: HandoverSourceType | null;
  handoverSourceUserId?: string | null;
  handoverSourceName?: string | null;
  receivedById?: string | null;
  physicalReceiptConfirmedAt?: Date | null;
  remarks?: string | null;
  backdateReason?: string | null;
}

/** An entry with everything the screens show about it. All ids are public UUIDs. */
export interface TransactionRecord {
  id: string;
  referenceCode: string;
  businessDate: string;
  recordedAt: string;
  type: TransactionType;
  entryRole: TransactionEntryRole;
  amountPaise: number;
  isSuperseded: boolean;
  actorId: string;
  actorName: string;
  departmentId: string | null;
  departmentName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  currentCategoryName: string | null;
  isProvisionalCategory: boolean;
  collectionMode: CollectionMode | null;
  customerName: string | null;
  consolidatedReference: string | null;
  salesCount: number | null;
  purpose: string | null;
  recipient: string | null;
  handoverSourceType: HandoverSourceType | null;
  handoverSourceUserId: string | null;
  handoverSourceName: string | null;
  receivedById: string | null;
  receivedByName: string | null;
  physicalReceiptConfirmedAt: string | null;
  remarks: string | null;
  backdateReason: string | null;
  receipt: { id: string; fileName: string; mimeType: ReceiptMimeType; sizeBytes: number; createdAt: string } | null;
  /** On a closing adjustment. */
  closing: { id: string; adjustmentReason: string | null } | null;
  /** On a reversal or replacement: the entry it corrects, and the correction. */
  original: { id: string; referenceCode: string } | null;
  createdByCorrection: { id: string; correctedByName: string } | null;
  /** On an entry that was corrected: what replaced it. */
  supersededBy: { id: string; correctedByName: string } | null;
  reversal: { id: string; referenceCode: string } | null;
  replacement: { id: string; referenceCode: string } | null;
  pendingRequest: { id: string; referenceCode: string } | null;
  /** The latest correction request made by the person whose entry this is. */
  latestRequest: {
    id: string;
    referenceCode: string;
    status: CorrectionRequestStatus;
    requestedAt: string;
    resolvedAt: string | null;
    reason: string;
    resolutionReason: string | null;
  } | null;
}

export type LockedDay = Omit<DayBalance, "status"> & { adjustmentPaise: number; verifiedCountPaise: number };

export interface EntrySource {
  actorId: string;
  actorName: string;
  departmentId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  type: TransactionRecord["type"];
}
