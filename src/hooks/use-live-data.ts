"use client";

import * as React from "react";
import type { ServiceResult } from "@shared/types/service-result";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { recall, remember } from "@/services/http-client";
import { toast } from "@/stores/toast-store";

interface LiveState<T> {
  key: string;
  data: T | null;
  error: string | null;
  errorCode?: string;
}

/**
 * Loads a screen's data, shows the last answer at once on a repeat visit, and loads again whenever saved data changes.
 * `key` names exactly what is shown: with another key, nothing of the old answer is ever shown, unless `keepPrevious` is
 * set. That is for lists, which would otherwise flash empty at every filter and page; `isStale` says the old one is showing.
 */
export function useLiveData<T>(key: string, load: () => Promise<ServiceResult<T>>, { keepPrevious = false } = {}) {
  const [stored, setStored] = React.useState<LiveState<T>>(() => ({ key, data: recall<T>(key), error: null }));
  const state = stored.key === key ? stored : { key, data: recall<T>(key) ?? (keepPrevious ? stored.data : null), error: null, errorCode: undefined };
  const latestLoad = React.useRef(load);
  const request = React.useRef(0);
  const held = React.useRef(false);

  React.useEffect(() => {
    latestLoad.current = load;
  });

  const reload = React.useCallback(async () => {
    if (held.current) return;
    const mine = ++request.current;
    const result = await latestLoad.current();
    if (mine !== request.current) return;
    if (result.ok) {
      remember(key, result.data);
      setStored({ key, data: result.data, error: null });
      return;
    }
    const last = recall<T>(key);
    if (last) toast({ title: "Couldn't refresh", description: "These figures may be out of date.", variant: "destructive" });
    setStored({ key, data: last, error: result.error.message, errorCode: result.error.code });
  }, [key]);

  React.useEffect(() => {
    void reload();
    return () => {
      request.current += 1;
    };
  }, [reload]);
  useDataRefresh(() => void reload());

  /** Keeps the screen still during a save of several steps, then loads the outcome. */
  const hold = React.useCallback(
    async <R>(task: () => Promise<R>): Promise<R> => {
      held.current = true;
      request.current += 1;
      try {
        return await task();
      } finally {
        held.current = false;
        await reload();
      }
    },
    [reload]
  );

  return { data: state.data, error: state.error, errorCode: state.errorCode, isStale: stored.key !== key, reload, hold };
}
