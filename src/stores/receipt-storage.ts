import type { ReceiptMimeType } from "@/types";

export const RECEIPT_IDB_NAME = "cashtrack-demo-receipts";
export const RECEIPT_IDB_STORE = "receipts";
export const RECEIPT_IDB_VERSION = 1;

/**
 * Documented provisional implementation constraint pending owner approval:
 * 5 MiB max per optional receipt photo attachment (JPEG, PNG, or WebP).
 */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export const SUPPORTED_RECEIPT_MIME_TYPES: readonly ReceiptMimeType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export interface StoredReceiptRecord {
  attachmentId: string;
  blob: Blob;
  mimeType: ReceiptMimeType;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ReceiptStorageAdapter {
  saveReceipt(record: StoredReceiptRecord): Promise<void>;
  getReceiptBlob(attachmentId: string): Promise<Blob | null>;
  deleteReceipt(attachmentId: string): Promise<void>;
  clearAllReceipts(): Promise<void>;
}

export function buildReceiptStorageKey(attachmentId: string): string {
  return `idb://${RECEIPT_IDB_NAME}/${RECEIPT_IDB_STORE}/${attachmentId}`;
}

export function normalizeReceiptMimeType(
  rawMimeType: string,
  fileName: string
): ReceiptMimeType | null {
  const normalizedMime = rawMimeType.trim().toLowerCase();
  if (normalizedMime === "image/jpeg" || normalizedMime === "image/jpg") {
    return "image/jpeg";
  }
  if (normalizedMime === "image/png") {
    return "image/png";
  }
  if (normalizedMime === "image/webp") {
    return "image/webp";
  }

  // Fallback check on filename when file system drops MIME type
  const lowerName = fileName.trim().toLowerCase();
  if (!normalizedMime) {
    if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) {
      return "image/jpeg";
    }
    if (lowerName.endsWith(".png")) {
      return "image/png";
    }
    if (lowerName.endsWith(".webp")) {
      return "image/webp";
    }
  }
  return null;
}

export function formatReceiptFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${Math.round(sizeBytes / 1024)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function validateBrowserImageDecode(blob: Blob): Promise<boolean> {
  if (typeof window === "undefined") {
    return true;
  }

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      const validDimensions = bitmap.width > 0 && bitmap.height > 0;
      bitmap.close();
      return validDimensions;
    } catch {
      return false;
    }
  }

  if (
    typeof Image !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    return new Promise<boolean>((resolve) => {
      const objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const ok = img.naturalWidth > 0 && img.naturalHeight > 0;
        URL.revokeObjectURL(objectUrl);
        resolve(ok);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(false);
      };
      img.src = objectUrl;
    });
  }

  return true;
}

export async function validateReceiptAttachment(
  file: Blob & { name?: string }
): Promise<
  | {
      ok: true;
      mimeType: ReceiptMimeType;
      sizeBytes: number;
      fileName: string;
    }
  | { ok: false; error: string }
> {
  const fileName =
    typeof file.name === "string" && file.name.trim()
      ? file.name.trim()
      : "receipt-image";
  const mimeType = normalizeReceiptMimeType(file.type || "", fileName);

  if (!mimeType) {
    return {
      ok: false,
      error: "Supported receipt formats are JPEG, PNG, and WebP images.",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: "Selected receipt file is empty.",
    };
  }

  if (file.size > RECEIPT_MAX_BYTES) {
    return {
      ok: false,
      error: `Receipt photo must be ${formatReceiptFileSize(
        RECEIPT_MAX_BYTES
      )} or smaller.`,
    };
  }

  const canDecode = await validateBrowserImageDecode(file);
  if (!canDecode) {
    return {
      ok: false,
      error:
        "Selected file could not be opened as a valid JPEG, PNG, or WebP image.",
    };
  }

  return {
    ok: true,
    mimeType,
    sizeBytes: file.size,
    fileName,
  };
}

interface StoredIdbEntry {
  attachmentId: string;
  mimeType: ReceiptMimeType;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  data: ArrayBuffer;
}

function openReceiptDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const request = indexedDB.open(RECEIPT_IDB_NAME, RECEIPT_IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RECEIPT_IDB_STORE)) {
        db.createObjectStore(RECEIPT_IDB_STORE, { keyPath: "attachmentId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new Error("Unable to open local receipt storage. Check browser storage.")
      );
  });
}

export class IndexedDbReceiptStorageAdapter implements ReceiptStorageAdapter {
  private readonly memoryFallback = new Map<string, StoredReceiptRecord>();

  async saveReceipt(record: StoredReceiptRecord): Promise<void> {
    if (typeof indexedDB === "undefined") {
      this.memoryFallback.set(record.attachmentId, record);
      return;
    }

    const buffer = await record.blob.arrayBuffer();
    const db = await openReceiptDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(RECEIPT_IDB_STORE, "readwrite");
        const store = tx.objectStore(RECEIPT_IDB_STORE);
        const entry: StoredIdbEntry = {
          attachmentId: record.attachmentId,
          mimeType: record.mimeType,
          fileName: record.fileName,
          sizeBytes: record.sizeBytes,
          createdAt: record.createdAt,
          data: buffer,
        };
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(
            new Error(
              "Unable to persist receipt image locally. Browser storage may be full or blocked."
            )
          );
        tx.onabort = () =>
          reject(
            new Error(
              "Unable to persist receipt image locally. Storage write was aborted."
            )
          );
      });
    } finally {
      db.close();
    }
  }

  async getReceiptBlob(attachmentId: string): Promise<Blob | null> {
    if (typeof indexedDB === "undefined") {
      return this.memoryFallback.get(attachmentId)?.blob ?? null;
    }

    const db = await openReceiptDatabase();
    try {
      return await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(RECEIPT_IDB_STORE, "readonly");
        const store = tx.objectStore(RECEIPT_IDB_STORE);
        const req = store.get(attachmentId);
        req.onsuccess = () => {
          const entry = req.result as StoredIdbEntry | undefined;
          if (!entry) {
            resolve(null);
            return;
          }
          resolve(new Blob([entry.data], { type: entry.mimeType }));
        };
        req.onerror = () =>
          reject(new Error("Unable to load receipt image from local storage."));
      });
    } finally {
      db.close();
    }
  }

  async deleteReceipt(attachmentId: string): Promise<void> {
    if (typeof indexedDB === "undefined") {
      this.memoryFallback.delete(attachmentId);
      return;
    }

    const db = await openReceiptDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(RECEIPT_IDB_STORE, "readwrite");
        tx.objectStore(RECEIPT_IDB_STORE).delete(attachmentId);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(new Error("Unable to remove receipt image from local storage."));
      });
    } finally {
      db.close();
    }
  }

  async clearAllReceipts(): Promise<void> {
    if (typeof indexedDB === "undefined") {
      this.memoryFallback.clear();
      return;
    }

    const db = await openReceiptDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(RECEIPT_IDB_STORE, "readwrite");
        tx.objectStore(RECEIPT_IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(new Error("Unable to clear local receipt storage."));
      });
    } finally {
      db.close();
    }
  }
}

export const receiptStorageAdapter = new IndexedDbReceiptStorageAdapter();
