import { callApi } from "@/services/http-client";
import type { Session, SignInCredentials } from "@shared/types/auth";
import type { UserRole } from "@shared/types/auth";

export const authService = {
  getSession: () => callApi<Session | null>("GET", "/api/auth/session"),
  signIn: (credentials: SignInCredentials) => callApi<Session>("POST", "/api/auth/sign-in", { body: credentials, read: true }),
  signOut: () => callApi<void>("POST", "/api/auth/sign-out", { read: true }),
  /** Notes in the audit trail that a page was refused. */
  denied: (requiredRole: UserRole) => callApi<void>("POST", "/api/auth/access-denied", { body: { requiredRole }, read: true }),
};
