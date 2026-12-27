import type { Session } from "@/types";

const DEMO_SESSION_STORAGE_KEY = "cashtrack:demo:session:v1";

interface StoredDemoSession {
  userId: string;
  signedInAt: string;
  sessionVersion?: number;
}

export const demoStorageAdapter = {
  readSessionReference(): StoredDemoSession | null {
    if (typeof window === "undefined") {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "userId" in parsed &&
        "signedInAt" in parsed &&
        typeof parsed.userId === "string" &&
        typeof parsed.signedInAt === "string"
      ) {
        const maybeSessionVersion =
          "sessionVersion" in parsed ? parsed.sessionVersion : undefined;
        if (!parsed.userId || !Number.isFinite(Date.parse(parsed.signedInAt)) ||
            (maybeSessionVersion !== undefined &&
              (typeof maybeSessionVersion !== "number" || !Number.isSafeInteger(maybeSessionVersion) || maybeSessionVersion < 1))) return null;
        return {
          userId: parsed.userId,
          signedInAt: parsed.signedInAt,
          ...(typeof maybeSessionVersion === "number" &&
          Number.isInteger(maybeSessionVersion)
            ? { sessionVersion: maybeSessionVersion }
            : {}),
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  writeSessionReference(session: Session): void {
    if (typeof window === "undefined") {
      return;
    }
    try {
      const payload: StoredDemoSession = {
        userId: session.user.id,
        signedInAt: session.signedInAt,
        sessionVersion:
          session.sessionVersion ?? session.user.sessionVersion ?? 1,
      };
      window.localStorage.setItem(
        DEMO_SESSION_STORAGE_KEY,
        JSON.stringify(payload)
      );
    } catch {
      throw new Error("Session storage unavailable.");
    }
  },

  clearSessionReference(): void {
    if (typeof window === "undefined") {
      return;
    }
    try {
      window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    } catch {
      // If removal is blocked, invalidate the persisted reference when possible.
      window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, "null");
    }
  },
};

/** Check the live browser reference again after waiting for a mutation lock. */
export function requireCurrentActor(
  users: readonly Session["user"][],
  actorId: string,
  role: Session["user"]["role"],
  signedInAt?: string,
): void {
  const reference = demoStorageAdapter.readSessionReference();
  const actor = users.find(user => user.id === actorId);
  if (!actor?.active || actor.role !== role || reference?.userId !== actorId ||
      (signedInAt && signedInAt !== reference.signedInAt) ||
      (reference.sessionVersion ?? 1) !== (actor.sessionVersion ?? 1)) {
    throw new Error("Session changed. Sign in again before retrying.");
  }
}
