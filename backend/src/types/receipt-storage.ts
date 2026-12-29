/** Private file storage for receipt photos. */
export interface ReceiptStorage {
  put(key: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  /** Null when the file doesn't exist. */
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}
