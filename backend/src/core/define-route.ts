import "server-only";
import type { ZodType } from "zod";
import type { UserRole } from "@shared/types/auth";
import type { ActionContext, Actor } from "../types/context";
import { readEnv } from "./env";
import { appError, invalidInput, notFound, unauthenticated } from "./errors";
import { errorResponse, jsonResponse } from "./http-responses";
import { isUuid } from "./ids";
import { clientIp } from "./request-meta";
import { getRuntime } from "./runtime";
import { loadActor, touchSession } from "./session";
import { readSessionToken } from "./session-cookie";

const MAX_JSON_BYTES = 64 * 1024;
const READ_METHODS = new Set(["GET", "HEAD"]);

interface RouteSpec<TBody, TQuery> {
  access: "public" | "signed_in";
  role?: UserRole;
  body?: ZodType<TBody>;
  query?: ZodType<TQuery>;
  /** false: this request isn't activity, so it must not keep a session alive. */
  touchesSession?: false;
  /** false: called by a scheduler, not a browser, and protected by its own secret. */
  checksOrigin?: false;
}

type RouteContext<TBody, TQuery, TActor> = Omit<ActionContext, "actor"> & {
  actor: TActor;
  request: Request;
  params: Record<string, string>;
  body: TBody;
  query: TQuery;
  idempotencyKey: string | null;
};

export type RouteHandler = (request: Request, context?: { params: Promise<Record<string, string>> }) => Promise<Response>;

function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw invalidInput(result.error.issues[0]?.message ?? "Check the details and try again.");
  return result.data;
}

/** Stops reading as soon as the limit is passed, so a huge request can't fill the memory. */
async function readBytes(request: Request): Promise<Uint8Array> {
  const tooLarge = "That request is too large.";
  if (Number(request.headers.get("content-length") ?? 0) > MAX_JSON_BYTES) throw invalidInput(tooLarge);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_JSON_BYTES) throw invalidInput(tooLarge);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(request: Request): Promise<unknown> {
  const bytes = await readBytes(request);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw invalidInput("The request could not be read.");
  }
}

/**
 * The only way to build an API route. The order matters: origin, session, role, same person, then the input.
 * Nobody learns how a route checks its input without being allowed to use it.
 */
export function defineRoute<TBody = undefined, TQuery = undefined>(
  spec: RouteSpec<TBody, TQuery> & { access: "signed_in" },
  handler: (ctx: RouteContext<TBody, TQuery, Actor>) => Promise<unknown>,
): RouteHandler;
export function defineRoute<TBody = undefined, TQuery = undefined>(
  spec: RouteSpec<TBody, TQuery> & { access: "public" },
  handler: (ctx: RouteContext<TBody, TQuery, Actor | null>) => Promise<unknown>,
): RouteHandler;
export function defineRoute<TBody, TQuery>(
  spec: RouteSpec<TBody, TQuery>,
  handler: (ctx: RouteContext<TBody, TQuery, never>) => Promise<unknown>,
): RouteHandler {
  return async (request, context) => {
    // Reading the request first tells Next.js that this response is never prepared in advance. It does so by
    // throwing while building, so this must stay outside the try.
    const token = readSessionToken(request);
    try {
      const isWrite = !READ_METHODS.has(request.method);
      if (isWrite && spec.checksOrigin !== false && request.headers.get("origin") !== readEnv().appOrigin) {
        throw appError("forbidden", "This request didn't come from CashTrack.");
      }
      const { db, clock } = getRuntime();
      const actor = token ? await loadActor(db, token, clock()) : null;
      if (spec.access === "signed_in") {
        if (!actor) throw unauthenticated();
        if (spec.role && actor.role !== spec.role) throw appError("forbidden", "You don't have permission to do this.");
        const openedBy = request.headers.get("x-cashtrack-user");
        if (openedBy && openedBy !== actor.id) {
          throw appError("session_changed", "Someone else signed in on this browser. Reload the page before continuing.");
        }
      }
      const params = (await context?.params) ?? {};
      if (!Object.values(params).every(isUuid)) throw notFound("Record");
      const body = spec.body ? parse(spec.body, await readJson(request)) : undefined;
      const query = spec.query ? parse(spec.query, Object.fromEntries(new URL(request.url).searchParams)) : undefined;
      const result = await handler({
        db, clock, actor: actor as never, ip: clientIp(request), request, params,
        body: body as TBody, query: query as TQuery, idempotencyKey: request.headers.get("idempotency-key"),
      });
      // The work is saved by now, so a failure here must not report it as failed.
      if (actor && spec.touchesSession !== false) {
        await touchSession(db, actor, clock()).catch(() => console.error(JSON.stringify({ message: "session_touch_failed" })));
      }
      return result instanceof Response ? result : jsonResponse(result);
    } catch (error) {
      return errorResponse(error, request);
    }
  };
}
