import { AccessManagementError } from "@/lib/access-management";

export const DEMO_CREDENTIAL_STORAGE_KEY = "cashtrack:demo:credentials:v1";

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;

export interface StoredCredentialVerifier {
  userId: string;
  algorithm: "pbkdf2-sha256";
  iterations: number;
  saltBase64: string;
  hashBase64: string;
  updatedAt: string;
}

export interface PersistedCredentialStoreState {
  version: 1;
  verifiersByUserId: Record<string, StoredCredentialVerifier>;
}

/**
 * Pre-derived salted PBKDF2-SHA256 verifiers for initial demonstration accounts
 * (`admin`, `staff01`, `staff02`) so zero plaintext passwords exist in storage or code.
 */
const INITIAL_SEED_VERIFIERS: Record<string, StoredCredentialVerifier> = {
  usr_admin_01: {
    userId: "usr_admin_01",
    algorithm: "pbkdf2-sha256",
    iterations: PBKDF2_ITERATIONS,
    saltBase64: "+Buwel3slYy34VxVoRzLpw==",
    hashBase64: "PzpQG2kOIaQk+MgcIalSrbbAyJtWl3rwyo26vo7FSIM=",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  usr_staff_wellness: {
    userId: "usr_staff_wellness",
    algorithm: "pbkdf2-sha256",
    iterations: PBKDF2_ITERATIONS,
    saltBase64: "8zdkb5eaTsDbDVYGNhpthQ==",
    hashBase64: "3fXMGonDyBfHwsRmXWYW98paQ6J9lNCyJt7A9SLiZJQ=",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  usr_staff_pharmacy: {
    userId: "usr_staff_pharmacy",
    algorithm: "pbkdf2-sha256",
    iterations: PBKDF2_ITERATIONS,
    saltBase64: "uisaiIZp7NywNtcYx7ekEw==",
    hashBase64: "R/20dMEQOYFTco5g952cBpCmKF1W9BraD88H98E/jNs=",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
};

export interface CredentialStorageAdapter {
  read(): Promise<PersistedCredentialStoreState>;
  write(state: PersistedCredentialStoreState): Promise<void>;
  captureRawBackup(): string | null;
  restoreRawBackup(raw: string | null): void;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(value, "base64"));
  }
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function assertWebCryptoAvailable(): Crypto {
  if (
    globalThis.isSecureContext === false ||
    typeof globalThis.crypto === "undefined" ||
    typeof globalThis.crypto.subtle === "undefined" ||
    typeof globalThis.crypto.getRandomValues !== "function"
  ) {
    throw new AccessManagementError(
      "credential_unavailable",
      "Browser Web Crypto (secure context: localhost or HTTPS) is required for credential verification and password management.",
    );
  }
  return globalThis.crypto;
}

async function derivePbkdf2Bits(
  cryptoApi: Crypto,
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(password);
  const keyMaterial = await cryptoApi.subtle.importKey(
    "raw",
    encoded,
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  const derived = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltCopy,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    DERIVED_BITS,
  );
  return new Uint8Array(derived);
}

export async function createCredentialVerifier(
  userId: string,
  password: string,
  updatedAt = new Date().toISOString(),
): Promise<StoredCredentialVerifier> {
  const cryptoApi = assertWebCryptoAvailable();
  const salt = new Uint8Array(SALT_BYTES);
  cryptoApi.getRandomValues(salt);
  const hashBytes = await derivePbkdf2Bits(
    cryptoApi,
    password,
    salt,
    PBKDF2_ITERATIONS,
  );
  return {
    userId,
    algorithm: "pbkdf2-sha256",
    iterations: PBKDF2_ITERATIONS,
    saltBase64: bytesToBase64(salt),
    hashBase64: bytesToBase64(hashBytes),
    updatedAt,
  };
}

export async function verifyPasswordAgainstVerifier(
  password: string,
  verifier: StoredCredentialVerifier,
): Promise<boolean> {
  if (verifier.algorithm !== "pbkdf2-sha256") return false;
  const cryptoApi = assertWebCryptoAvailable();
  const salt = base64ToBytes(verifier.saltBase64);
  const expected = base64ToBytes(verifier.hashBase64);
  const derived = await derivePbkdf2Bits(
    cryptoApi,
    password,
    salt,
    verifier.iterations,
  );
  return constantTimeEqual(derived, expected);
}

function buildSeedCredentialState(): PersistedCredentialStoreState {
  const verifiersByUserId: Record<string, StoredCredentialVerifier> = {};
  for (const [userId, verifier] of Object.entries(INITIAL_SEED_VERIFIERS)) {
    verifiersByUserId[userId] = { ...verifier };
  }
  return {
    version: 1,
    verifiersByUserId,
  };
}

function isValidVerifier(candidate: unknown): candidate is StoredCredentialVerifier {
  if (!candidate || typeof candidate !== "object") return false;
  const v = candidate as Partial<StoredCredentialVerifier>;
  return (
    typeof v.userId === "string" &&
    v.algorithm === "pbkdf2-sha256" &&
    typeof v.iterations === "number" &&
    Number.isInteger(v.iterations) &&
    v.iterations === PBKDF2_ITERATIONS &&
    typeof v.saltBase64 === "string" &&
    typeof v.hashBase64 === "string" &&
    /^[A-Za-z0-9+/]{22}==$/.test(v.saltBase64) &&
    /^[A-Za-z0-9+/]{43}=$/.test(v.hashBase64) &&
    typeof v.updatedAt === "string"
  );
}

export function normalizeCredentialStoreState(
  parsed: unknown,
): PersistedCredentialStoreState {
  const state = parsed as Partial<PersistedCredentialStoreState> | null;
  const records = state?.verifiersByUserId;
  if (state?.version !== 1 || !records || typeof records !== "object" ||
      Array.isArray(records) ||
      Object.keys(INITIAL_SEED_VERIFIERS).some(id => !Object.hasOwn(records, id)) ||
      Object.entries(records).some(([id, v]) => !isValidVerifier(v) || v.userId !== id)) {
    throw new AccessManagementError("storage_failure", "Credential data is invalid. Restore the saved credentials.");
  }
  return { version: 1, verifiersByUserId: records };
}

export class BrowserCredentialStorageAdapter implements CredentialStorageAdapter {
  private memoryFallback: PersistedCredentialStoreState | null = null;
  private readonly storageKey: string;

  constructor(storageKey = DEMO_CREDENTIAL_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  private getStorage(): Storage | null {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  }

  async read(): Promise<PersistedCredentialStoreState> {
    const storage = this.getStorage();
    if (!storage) {
      if (!this.memoryFallback) {
        this.memoryFallback = buildSeedCredentialState();
      }
      return structuredClone(this.memoryFallback);
    }
    const raw = storage.getItem(this.storageKey);
    if (raw === null) {
      // Only an untouched seed catalog (or a legacy pre-catalog ledger) can bootstrap.
      const rawLedger = storage.getItem("cashtrack:demo:ledger:v1");
      if (rawLedger !== null) {
        const ledger = JSON.parse(rawLedger);
        if (ledger.catalogRevision > 1 || ledger.catalogUsers?.some(
          (user: { id: string; sessionVersion?: number }) =>
            !Object.hasOwn(INITIAL_SEED_VERIFIERS, user.id) || (user.sessionVersion ?? 1) !== 1
        )) {
          throw new AccessManagementError("storage_failure", "Credential store missing for an existing catalog.");
        }
      }
      const seed = buildSeedCredentialState();
      storage.setItem(this.storageKey, JSON.stringify(seed));
      return seed;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new AccessManagementError(
        "storage_failure",
        "Stored credential metadata is unreadable and was preserved rather than overwritten.",
      );
    }
    return normalizeCredentialStoreState(parsed);
  }

  async write(state: PersistedCredentialStoreState): Promise<void> {
    const storage = this.getStorage();
    if (!storage) {
      this.memoryFallback = structuredClone(state);
      return;
    }
    try {
      storage.setItem(this.storageKey, JSON.stringify(state));
    } catch (error) {
      throw new AccessManagementError(
        "storage_failure",
        error instanceof Error
          ? `Failed to persist credential verifier: ${error.message}`
          : "Failed to persist credential verifier.",
      );
    }
  }

  captureRawBackup(): string | null {
    const storage = this.getStorage();
    if (!storage) {
      return this.memoryFallback ? JSON.stringify(this.memoryFallback) : null;
    }
    return storage.getItem(this.storageKey);
  }

  restoreRawBackup(raw: string | null): void {
    const storage = this.getStorage();
    if (!storage) {
      this.memoryFallback = raw
        ? (JSON.parse(raw) as PersistedCredentialStoreState)
        : null;
      return;
    }
    if (raw === null) {
      storage.removeItem(this.storageKey);
    } else {
      storage.setItem(this.storageKey, raw);
    }
  }
}

export class InMemoryCredentialStorageAdapter implements CredentialStorageAdapter {
  private state: PersistedCredentialStoreState;

  constructor(initial?: PersistedCredentialStoreState) {
    this.state = initial ? structuredClone(initial) : buildSeedCredentialState();
  }

  async read(): Promise<PersistedCredentialStoreState> {
    return structuredClone(this.state);
  }

  async write(state: PersistedCredentialStoreState): Promise<void> {
    this.state = structuredClone(state);
  }

  captureRawBackup(): string | null {
    return JSON.stringify(this.state);
  }

  restoreRawBackup(raw: string | null): void {
    this.state = raw
      ? (JSON.parse(raw) as PersistedCredentialStoreState)
      : buildSeedCredentialState();
  }
}
