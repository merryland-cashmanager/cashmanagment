import "server-only";
import { signInContract } from "@shared/contracts/auth";
import { defineRoute } from "@backend/core/define-route";
import { jsonResponse } from "@backend/core/http-responses";
import { clientIp, userAgent } from "@backend/core/request-meta";
import { SESSION_LIFETIME, toSession } from "@backend/core/session";
import { clearedSessionCookie, sessionCookie } from "@backend/core/session-cookie";
import { recordAccessDenied } from "@backend/services/auth/record-access-denied";
import { signIn } from "@backend/services/auth/sign-in";
import { signOut } from "@backend/services/auth/sign-out";

export const signInRoute = defineRoute({ access: "public", body: signInContract, touchesSession: false }, async ({ db, clock, actor, request, body }) => {
  const { session, token } = await signIn(
    { db, clock, ip: clientIp(request), userAgent: userAgent(request), currentSessionId: actor?.sessionId ?? null },
    body,
  );
  return jsonResponse(session, { "Set-Cookie": sessionCookie(token, SESSION_LIFETIME / 1000) });
});

export const signOutRoute = defineRoute({ access: "public", touchesSession: false }, async ({ actor, ...ctx }) => {
  if (actor) await signOut({ ...ctx, actor });
  return jsonResponse(null, { "Set-Cookie": clearedSessionCookie() });
});

/** Who is signed in, or null. */
export const sessionRoute = defineRoute({ access: "public", touchesSession: false }, async ({ actor }) => (actor ? toSession(actor) : null));

export const accessDeniedRoute = defineRoute({ access: "signed_in" }, async (ctx) => recordAccessDenied(ctx));
