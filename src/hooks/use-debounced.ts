"use client";

import * as React from "react";

/** The value once it has stopped changing, so typing doesn't ask the server at every letter. */
export function useDebounced<T>(value: T, delay = 250): T {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
