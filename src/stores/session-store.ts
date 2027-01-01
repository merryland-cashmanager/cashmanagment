"use client";

import { create } from "zustand";
import { authService } from "@/services";
import { setClientSession } from "@/services/http-client";
import type { Session, SignInCredentials } from "@shared/types/auth";
import { useToastStore } from "./toast-store";

interface SessionState {
  session: Session | null;
  hydrated: boolean;
  isLoading: boolean;
  error: string | null;
  hydrateSession: () => Promise<void>;
  syncSession: () => Promise<void>;
  signIn: (credentials: SignInCredentials) => Promise<Session | null>;
  signOut: () => Promise<boolean>;
  clearError: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  session: null,
  hydrated: false,
  isLoading: false,
  error: null,

  async hydrateSession() {
    if (get().hydrated) return;
    set({ isLoading: true, error: null });
    const sessionResult = await authService.getSession();

    set({
      session: sessionResult.ok ? sessionResult.data : null,
      hydrated: true,
      isLoading: false,
      error: sessionResult.ok ? null : sessionResult.error.message,
    });
  },

  async syncSession() {
    const sessionResult = await authService.getSession();
    // No answer says nothing about the session. Dropping it would close the page, and a half-filled form with it.
    if (!sessionResult.ok) return;
    if (get().session?.user.id !== sessionResult.data?.user.id) {
      useToastStore.getState().clearToasts();
    }
    set((prev) => {
      const nextSession = sessionResult.data;
      if (!nextSession) {
        if (!prev.session && prev.hydrated) return prev;
        return {
          session: null,
          hydrated: true,
          isLoading: false,
          error: null,
        };
      }
      if (
        prev.session?.user.id === nextSession.user.id &&
        (prev.session.sessionVersion ?? 1) ===
          (nextSession.sessionVersion ?? 1) &&
        prev.session.signedInAt === nextSession.signedInAt &&
        prev.session.user.name === nextSession.user.name &&
        prev.session.user.username === nextSession.user.username &&
        prev.session.user.departmentId === nextSession.user.departmentId &&
        prev.session.user.active === nextSession.user.active
      ) {
        return prev;
      }
      return {
        session: nextSession,
        hydrated: true,
        isLoading: false,
        error: null,
      };
    });
  },

  async signIn(credentials: SignInCredentials) {
    useToastStore.getState().clearToasts();
    set({ isLoading: true, error: null });
    const result = await authService.signIn(credentials);
    if (!result.ok) {
      set({ isLoading: false, error: result.error.message });
      return null;
    }
    set({
      session: result.data,
      hydrated: true,
      isLoading: false,
      error: null,
    });
    return result.data;
  },

  async signOut() {
    useToastStore.getState().clearToasts();
    set({ isLoading: true, error: null });
    const result = await authService.signOut();
    // Still signed in on the server, so say so: on a shared phone the next person could carry on as this one.
    if (!result.ok) {
      set({ isLoading: false });
      return false;
    }
    set({ session: null, isLoading: false, error: null });
    return true;
  },

  clearError() {
    set({ error: null });
  },
}));

// Every request says who the page was opened by; an ended or swapped session is picked up at once.
useSessionStore.subscribe((state) => setClientSession(state.session?.user.id ?? null));
setClientSession(null, () => {
  if (useSessionStore.getState().session) void useSessionStore.getState().syncSession();
});
