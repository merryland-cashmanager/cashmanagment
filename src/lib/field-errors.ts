import type { z } from "zod";

/** The first message for each field, to show beside it. */
export function fieldErrors(error: z.ZodError | undefined): Record<string, string> {
  const messages: Record<string, string> = {};
  for (const { path, message } of error?.issues ?? []) messages[String(path[0] ?? "form")] ??= message;
  return messages;
}
