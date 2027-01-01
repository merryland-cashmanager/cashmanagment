import type { ServiceError, ServiceResult } from "@shared/types/service-result";

/** Fired on the window when saved data changed, here or somewhere else. */
export const DATA_CHANGED_EVENT = "cashtrack:data-changed";
const UNCONFIRMED = "We couldn't confirm this was saved. Try again; it won't be saved twice.";
const UNREACHABLE = "CashTrack can't be reached. Check the connection and try again.";

/** Long enough for a large report on a slow phone, short enough that nobody waits forever. */
const TIMEOUT = 60_000;

/** Last answers, so a screen opened again shows at once while it asks for news. Never outlives the person signed in. */
const answers = new Map<string, unknown>();
export const recall = <T>(key: string) => (answers.get(key) as T | undefined) ?? null;
export function remember(key: string, data: unknown): void {
  answers.delete(key);
  answers.set(key, data);
  // The oldest goes first, so a day of searching doesn't pile up.
  if (answers.size > 40) for (const oldest of answers.keys()) return void answers.delete(oldest);
}

let userId: string | null = null;
let onSessionLost: () => void = () => {};

/** The session store says who opened the page, and what to do when that stops being true. */
export function setClientSession(id: string | null, lost?: () => void): void {
  if (id !== userId) answers.clear();
  userId = id;
  if (lost) onSessionLost = lost;
}

export interface CallOptions {
  body?: unknown;
  idempotencyKey?: string;
  /** A POST that only reads, such as a search. */
  read?: boolean;
}

export async function callApi<T>(method: "GET" | "POST" | "PATCH", path: string, options: CallOptions = {}): Promise<ServiceResult<T>> {
  const writes = method !== "GET" && !options.read;
  const headers: Record<string, string> = {};
  if (userId) headers["x-cashtrack-user"] = userId;
  if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const unknown: ServiceResult<T> = { ok: false, error: { code: "unavailable", message: writes ? UNCONFIRMED : UNREACHABLE } };
  let answer: { ok: true; data: T } | { ok: false; error: ServiceError };
  try {
    const response = await fetch(path, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    answer = await response.json();
    if (typeof answer?.ok !== "boolean") return unknown;
  } catch {
    return unknown;
  }
  if (!answer.ok) {
    const { code } = answer.error;
    if (code === "unauthenticated" || code === "session_changed") onSessionLost();
    return code === "unavailable" && writes ? unknown : answer;
  }
  if (writes && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: "write" }));
  return answer;
}
