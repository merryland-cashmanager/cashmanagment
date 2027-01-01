"use client";

import { useRouter } from "next/navigation";
import { toast, useSessionStore } from "@/stores";

export function useSignOut() {
  const router = useRouter();
  const signOut = useSessionStore((state) => state.signOut);
  return async () => {
    if (await signOut()) {
      toast({ title: "Signed out" });
      router.replace("/login");
    } else toast({ title: "You are still signed in", description: "Check the connection and try again.", variant: "destructive" });
  };
}
