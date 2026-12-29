import "server-only";
import { pgError, toKnownError } from "./database-errors";
import { SetupError } from "./errors";

export function jsonResponse(data: unknown, headers: Record<string, string> = {}): Response {
  return Response.json({ ok: true, data: data ?? null }, { headers: { "Cache-Control": "no-store", ...headers } });
}

/** Where in the code it happened: the stack without its first lines, which repeat the message. */
const placesIn = (error: unknown) => (((error as Error)?.stack ?? "").match(/^ {4}at .+$/gm) ?? []).slice(0, 4).map((line) => line.trim());

export function errorResponse(error: unknown, request: Request): Response {
  const known = toKnownError(error);
  if (!known) {
    // Never the message: driver messages can carry names and amounts. Paths hold only record ids.
    const { code, constraint } = pgError(error);
    console.error(JSON.stringify({
      message: "unexpected_api_error", method: request.method, path: new URL(request.url).pathname, name: (error as Error)?.name ?? null,
      code: code ?? null, constraint: constraint ?? null, at: placesIn(error), ...(error instanceof SetupError ? { setup: error.message } : {}),
    }));
  }
  const code = known?.code ?? "unavailable";
  const message = known?.message ?? "Something went wrong. Please try again.";
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (known?.retryAfterSeconds) headers["Retry-After"] = String(known.retryAfterSeconds);
  return Response.json({ ok: false, error: { code, message } }, { status: known?.status ?? 503, headers });
}
