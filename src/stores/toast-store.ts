"use client";

import { create } from "zustand";

export type ToastVariant = "default" | "success" | "warning" | "destructive";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastState {
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  pushToast(toast) {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    // One at a time: the newest is what just happened, and two would cover the page on a phone.
    set({ toasts: [{ ...toast, id }] });
    return id;
  },
  dismissToast(id) {
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    }));
  },
  clearToasts() {
    set({ toasts: [] });
  },
}));

export function toast(input: {
  title: string;
  description?: string;
  variant?: ToastVariant;
}): string {
  return useToastStore.getState().pushToast({
    title: input.title,
    description: input.description,
    variant: input.variant ?? "default",
  });
}
