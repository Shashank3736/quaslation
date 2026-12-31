import { timingSafeEqual } from "node:crypto";
import { runDueReleases } from "@/lib/db/releases";
import { refreshPending, sendPendingDiscord } from "@/lib/db/deliveries";
import { refreshRelease } from "@/lib/release-cache";

export const maxDuration = 60;
export async function POST(request: Request) {
  const secret = process.env.RELEASE_CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || secret.length < 32 || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return new Response(null, { status: 401 });
  if (process.env.V4_PAUSE_RELEASES === "1")
    return Response.json({ paused: true }, { status: 503 });
  const result = await runDueReleases();
  const cache = await refreshPending(refreshRelease);
  const discord = await sendPendingDiscord();
  return Response.json({ ...result, cache, discord, finishedAt: new Date().toISOString() },
    { status: result.failed ? 503 : 200 });
}
