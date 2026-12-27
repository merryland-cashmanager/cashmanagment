import { authRepository, AuthRepositoryError } from "@/repositories";
import type { ServiceResult, Session, SignInCredentials } from "@/types";

export const authService = {
  async getSession(): Promise<ServiceResult<Session | null>> {
    try {
      const session = await authRepository.getSession();
      return { ok: true, data: session };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to verify current session.",
        },
      };
    }
  },

  async signIn(
    credentials: SignInCredentials
  ): Promise<ServiceResult<Session>> {
    const username = typeof credentials?.username === "string" ? credentials.username.trim() : "";
    const password = typeof credentials?.password === "string" ? credentials.password : "";

    if (!username || !password) {
      return {
        ok: false,
        error: {
          code: "invalid_input",
          message: "Username and password are required.",
        },
      };
    }

    try {
      const session = await authRepository.signInWithCredentials({
        username,
        password,
      });
      return { ok: true, data: session };
    } catch (error) {
      if (!(error instanceof AuthRepositoryError)) {
        return {
          ok: false,
          error: {
            code: "unavailable",
            message: typeof globalThis.navigator?.locks?.request === "function"
              ? "Sign-in unavailable. Check secure browser access and storage, then retry."
              : "Sign-in requires Web Locks. Use a supported browser on HTTPS or localhost.",
          },
        };
      }
      return {
        ok: false,
        error: {
          code: "unauthenticated",
          message: "Invalid username or password. Check your details and try again.",
        },
      };
    }
  },

  async signOut(): Promise<ServiceResult<void>> {
    try {
      await authRepository.signOut();
      return { ok: true, data: undefined };
    } catch {
      return {
        ok: false,
        error: {
          code: "unavailable",
          message: "Unable to sign out cleanly.",
        },
      };
    }
  },
};
