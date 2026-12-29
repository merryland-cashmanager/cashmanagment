import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { defineRoute } from "@backend/core/define-route";
import { readEnv } from "@backend/core/env";
import { unauthenticated } from "@backend/core/errors";
import { runDailyJob } from "@backend/services/maintenance/run-daily-job";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Called by the host's scheduler, which proves itself with CRON_SECRET instead of a session. */
export const dailyJobRoute = defineRoute({ access: "public", checksOrigin: false }, (ctx) => {
  const { cronSecret } = readEnv();
  const given = ctx.request.headers.get("authorization") ?? "";
  if (!cronSecret || !timingSafeEqual(digest(given), digest(`Bearer ${cronSecret}`))) throw unauthenticated();
  return runDailyJob(ctx);
});
