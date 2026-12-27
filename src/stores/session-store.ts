"use client";

import { create } from "zustand";
import { authService } from "@/services";
import type { Session, SignInCredentials } from "@/types";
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
    if (get().session?.user.id !== (sessionResult.ok ? sessionResult.data?.user.id : undefined)) {
      useToastStore.getState().clearToasts();
    }
    set((prev) => {
      const nextSession = sessionResult.ok ? sessionResult.data : null;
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
    set({ session: null, isLoading: false, error: result.ok ? null : result.error.message });
    return result.ok;
  },

  clearError() {
    set({ error: null });
  },
}));
