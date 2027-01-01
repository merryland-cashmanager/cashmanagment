import "server-only";
import type { ReceiptStorage } from "../types/receipt-storage";
import { readEnv, type Env } from "./env";
import { SetupError } from "./errors";

/** Keeps photos in memory: for tests and local work only. */
export function createMemoryStorage(): ReceiptStorage & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    put: async (key, bytes) => void files.set(key, bytes),
    get: async (key) => files.get(key) ?? null,
    remove: async (key) => void files.delete(key),
  };
}

const TIMEOUT = 20_000;
const fetchInTime: typeof fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });

/** A private Supabase bucket. Only the server holds the key, so photos are reached only through our routes. */
export function createSupabaseStorage(supabase: NonNullable<Env["supabase"]>, send: typeof fetch = fetchInTime): ReceiptStorage {
  const address = (key: string) => `${supabase.url.replace(/\/$/, "")}/storage/v1/object/${supabase.bucket}/${key}`;
  const { secretKey } = supabase;
  // New secret keys (sb_secret_…) are refused as a bearer token; the older service key is a real token and needs it.
  const auth = { apikey: secretKey, ...(secretKey.startsWith("eyJ") ? { authorization: `Bearer ${secretKey}` } : {}) };
  const failed = (action: string, status: number) => new Error(`Receipt storage could not ${action} a photo (${status}).`);
  return {
    async put(key, bytes, mimeType) {
      const response = await send(address(key), { method: "POST", headers: { ...auth, "content-type": mimeType }, body: bytes as BodyInit });
      if (!response.ok) throw failed("save", response.status);
    },
    async get(key) {
      const response = await send(address(key), { headers: auth });
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
      // A missing file comes back as 404, or as 400 with a 404 inside.
      if (response.status === 404 || (response.status === 400 && (await response.text()).includes('"404"'))) return null;
      throw failed("open", response.status);
    },
    async remove(key) {
      const response = await send(address(key), { method: "DELETE", headers: auth });
      if (!response.ok && response.status !== 404) throw failed("remove", response.status);
    },
  };
}

const refuse = async (): Promise<never> => {
  throw new SetupError("Receipt storage is not set up: SUPABASE_URL, SUPABASE_SECRET_KEY");
};
/** The screens don't offer photos, so the app runs without a bucket. */
const noStorage: ReceiptStorage = { put: refuse, get: refuse, remove: refuse };

export function createReceiptStorage(): ReceiptStorage {
  const { supabase } = readEnv();
  if (supabase) return createSupabaseStorage(supabase);
  return process.env.NODE_ENV === "production" ? noStorage : createMemoryStorage();
}
