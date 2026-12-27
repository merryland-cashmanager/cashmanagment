import { getCurrentBusinessDateIST } from "@/lib/dates";
import { getNormalizedUsernameKey } from "@/lib/access-management";
import {
  BrowserCredentialStorageAdapter,
  verifyPasswordAgainstVerifier,
  type CredentialStorageAdapter,
} from "@/stores/credential-storage";
import { demoStorageAdapter } from "@/stores/demo-storage";
import {
  withLedgerMutationLock, ledgerStorageAdapter,
  type LedgerPersistenceAdapter,
} from "@/stores/ledger-storage";
import type {
  Session,
  SignInCredentials,
  User,
} from "@/types";
import { AuthRepositoryError, type AuthRepository } from "../contracts";

interface SessionStoragePort {
  readSessionReference(): {
    userId: string;
    signedInAt: string;
    sessionVersion?: number;
  } | null;
  writeSessionReference(session: Session): void;
  clearSessionReference(): void;
}

interface MockAuthRepositoryOptions {
  persistence?: LedgerPersistenceAdapter;
  credentials?: CredentialStorageAdapter;
  sessionStorage?: SessionStoragePort;
  getBusinessDate?: () => string;
}

export class MockAuthRepository implements AuthRepository {
  private readonly persistence: LedgerPersistenceAdapter;
  private readonly credentials: CredentialStorageAdapter;
  private readonly sessionStorage: SessionStoragePort;
  private readonly getBusinessDate: () => string;

  constructor(options: MockAuthRepositoryOptions = {}) {
    this.persistence = options.persistence ?? ledgerStorageAdapter;
    this.credentials =
      options.credentials ?? new BrowserCredentialStorageAdapter();
    this.sessionStorage = options.sessionStorage ?? demoStorageAdapter;
    this.getBusinessDate = options.getBusinessDate ?? getCurrentBusinessDateIST;
  }

  private listCatalogUsers(): readonly User[] {
    return this.persistence.loadOrSeed(this.getBusinessDate()).catalogUsers;
  }

  private record(user: User, eventType: "login"|"logout"|"session_revoked"|"access_denied", target = "session") {
    const businessDate = this.getBusinessDate();
    const state = this.persistence.loadOrSeed(businessDate);
    state.auditEvents.push({
      id: crypto.randomUUID(), eventType, entityType:"session", entityId:target,
      businessDate, actorUserId:user.id, actorName:user.role, actorRole:user.role,
      occurredAt:new Date().toISOString(), action:eventType, summary:eventType.replaceAll("_"," ") + " · " + target,
    });
    this.persistence.saveState(state);
  }

  async denied(required: User["role"]) {
    const session = await this.getSession();
    if (!session || session.user.role === required) return;
    await withLedgerMutationLock(async () => {
      const ref = this.sessionStorage.readSessionReference();
      if (ref?.userId === session.user.id && ref.signedInAt === session.signedInAt)
        this.record(session.user,"access_denied",required + " workspace");
    });
  }

  async getSession(): Promise<Session | null> {
    const stored = this.sessionStorage.readSessionReference();
    if (!stored) {
      return null;
    }

    const matchedUser = this.listCatalogUsers().find(
      (user) => user.id === stored.userId,
    );

    const currentVersion = matchedUser?.sessionVersion ?? 1;
    const storedVersion = stored.sessionVersion ?? 1;
    if (!matchedUser?.active || storedVersion !== currentVersion) {
      await withLedgerMutationLock(async () => {
        const latest = this.sessionStorage.readSessionReference();
        if (latest?.userId !== stored.userId || latest.signedInAt !== stored.signedInAt) return;
        this.sessionStorage.clearSessionReference();
        if (matchedUser) this.record(matchedUser,"session_revoked");
      });
      return null;
    }

    return {
      user: { ...matchedUser },
      signedInAt: stored.signedInAt,
      isDemoSession: true,
      sessionVersion: currentVersion,
    };
  }

  async signInWithCredentials(
    credentials: SignInCredentials,
  ): Promise<Session> {
    if (await this.getSession()) throw new AuthRepositoryError("forbidden", "Sign out first.");
    const usernameKey = getNormalizedUsernameKey(credentials.username);
    // Preserve exact password input without silent trimming.
    const password = credentials.password;

    if (!usernameKey || !password) {
      throw new AuthRepositoryError(
        "invalid_credentials",
        "Enter both username and password to continue.",
      );
    }

    const matchedUser = this.listCatalogUsers().find(
      (user) => getNormalizedUsernameKey(user.username) === usernameKey,
    );

    const records = (await this.credentials.read()).verifiersByUserId;
    const verifier = matchedUser ? records[matchedUser.id] : undefined;
    // Equalize derivation work only. A dummy comparison can never grant access.
    const matches = await verifyPasswordAgainstVerifier(password, verifier ?? records.usr_admin_01);
    return withLedgerMutationLock(async () => {
      const latest = this.listCatalogUsers().find(user => user.id === matchedUser?.id);
      if (!matches || !verifier || !matchedUser?.active || !latest?.active ||
          latest.sessionVersion !== matchedUser.sessionVersion ||
          latest.username !== matchedUser.username || this.sessionStorage.readSessionReference()) {
        throw new AuthRepositoryError("invalid_credentials", "Invalid username or password.");
      }

      const sessionVersion = latest.sessionVersion ?? 1;
      const session: Session = {
        user: { ...latest },
        signedInAt: new Date().toISOString(),
        isDemoSession: true,
        sessionVersion,
      };

      this.sessionStorage.writeSessionReference(session);
      try { this.record(latest,"login"); }
      catch (error) { this.sessionStorage.clearSessionReference(); throw error; }
      return session;
    });
  }

  async signOut(): Promise<void> {
    const ref = this.sessionStorage.readSessionReference();
    if (!ref) return;
    this.sessionStorage.clearSessionReference();
    await withLedgerMutationLock(async () => {
      const actor = this.listCatalogUsers().find(u=>u.id===ref.userId);
      if (actor) this.record(actor,"logout");
    });
  }
}
