import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from ".";
import { chapter, notificationDelivery as delivery, releaseEvent, novel } from "./schema";

export type Refresh = (novelSlug: string, chapterSlugs: string[]) => void | Promise<void>;
type Job = Awaited<ReturnType<typeof ready>>[number];

function ready(channel: "CACHE" | "DISCORD", now: Date, novelId?: number) {
  return db.select({
    id: delivery.id, novelId: novel.id, novelSlug: novel.slug, title: novel.title,
    slug: chapter.slug, serial: chapter.serial, chapterTitle: chapter.title,
  }).from(delivery)
    .innerJoin(releaseEvent, eq(releaseEvent.id, delivery.eventId))
    .innerJoin(chapter, eq(chapter.id, releaseEvent.chapterId))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(and(eq(delivery.channel, channel), eq(delivery.status, "PENDING"),
      lte(delivery.nextAttempt, now), novelId === undefined ? undefined : eq(novel.id, novelId)))
    .orderBy(asc(delivery.id)).limit(channel === "CACHE" ? 500 : 10);
}

async function recover(channel: "CACHE" | "DISCORD", now: Date) {
  const remote = channel === "DISCORD";
  await db.update(delivery).set({
    status: remote ? "UNCERTAIN" : "PENDING",
    detail: remote ? "Interrupted after claim. Check the channel before retrying." : "Refresh interrupted",
  }).where(and(eq(delivery.channel, channel), eq(delivery.status, "SENDING"), lte(delivery.nextAttempt, now)));
}

async function claim(id: number, now: Date) {
  const [row] = await db.update(delivery).set({
    status: "SENDING", attempts: sql`${delivery.attempts} + 1`,
    nextAttempt: new Date(now.getTime() + 120000),
  }).where(and(eq(delivery.id, id), eq(delivery.status, "PENDING"), lte(delivery.nextAttempt, now)))
    .returning({ attempts: delivery.attempts });
  return row?.attempts;
}

async function finish(id: number, attempts: number, now: Date,
  status: "CONFIRMED" | "PENDING" | "UNCERTAIN" | "DISABLED", detail: string | null = null, retrySeconds = 0) {
  const delay = Math.max(retrySeconds, Math.min(1800, 15 * 2 ** Math.min(attempts, 7)));
  await db.update(delivery).set({ status, detail, confirmedAt: status === "CONFIRMED" ? now : null,
    nextAttempt: new Date(now.getTime() + delay * 1000) })
    .where(and(eq(delivery.id, id), eq(delivery.status, "SENDING"), eq(delivery.attempts, attempts)));
}

// Cache invalidation is safe to repeat. Network sends are not.
export async function refreshPending(refresh: Refresh, novelId?: number, now = new Date()) {
  await recover("CACHE", now);
  const jobs = await ready("CACHE", now, novelId);
  let confirmed = 0;
  for (const [book, group] of Map.groupBy(jobs, j => j.novelId)) {
    const claimed = new Map<number, number>();
    for (const job of group) {
      const attempts = await claim(job.id, now);
      if (attempts) claimed.set(job.id, attempts);
    }
    if (!claimed.size) continue;
    try {
      const serials = [...new Set(group.flatMap(j => [j.serial - 1, j.serial, j.serial + 1]))];
      const rows = await db.select({ slug: chapter.slug }).from(chapter)
        .where(and(eq(chapter.novelId, book), inArray(chapter.serial, serials)));
      await refresh(group[0].novelSlug, rows.map(r => r.slug));
      for (const [id, n] of claimed) await finish(id, n, now, "CONFIRMED");
      confirmed += claimed.size;
    } catch {
      for (const [id, n] of claimed) await finish(id, n, now, "PENDING", "Cache refresh failed");
    }
  }
  return confirmed;
}

async function postDiscord(job: Job, url: string, request: typeof fetch) {
  const webhook = new URL(url);
  webhook.searchParams.set("wait", "true");
  const destination = new URL(`/novels/${encodeURIComponent(job.novelSlug)}/${encodeURIComponent(job.slug)}`,
    process.env.NEXT_PUBLIC_SITE_URL || "https://quaslation.com");
  return request(webhook, {
    method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
    signal: AbortSignal.timeout(3000),
    body: JSON.stringify({ allowed_mentions: { parse: [] }, embeds: [{
      title: `${job.title} · Chapter ${job.serial}`.slice(0, 256),
      description: job.chapterTitle.slice(0, 4096), url: destination.href,
    }] }),
  });
}

export async function sendPendingDiscord(now = new Date(), request = fetch, url = process.env.DISCORD_WEBHOOK_URL) {
  if (process.env.V4_REHEARSAL_MODE === "1" || process.env.VERCEL_ENV === "preview") return 0;
  await recover("DISCORD", now);
  const jobs = await ready("DISCORD", now);
  let confirmed = 0;
  for (const job of jobs) {
    const n = await claim(job.id, now);
    if (!n) continue;
    if (!url) {
      await finish(job.id, n, now, "DISABLED", "Webhook not configured");
      continue;
    }
    let response: Response;
    try {
      response = await postDiscord(job, url, request);
    } catch {
      await finish(job.id, n, now, "UNCERTAIN", "No confirmation. Check Discord before retrying.");
      continue;
    }
    if (response.ok) {
      const message = await response.json().catch(() => null);
      if (typeof message?.id === "string" && message.id) {
        await finish(job.id, n, now, "CONFIRMED", `Discord message ${message.id}`);
        confirmed++;
      } else {
        await finish(job.id, n, now, "UNCERTAIN", "No message ID returned. Check the channel.");
      }
    } else if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      const after = Number(response.headers.get("retry-after"));
      await finish(job.id, n, now, "PENDING", `Discord rejected request (${response.status})`,
        Number.isFinite(after) ? Math.min(after, 86400) : 0);
      if (response.status === 429) break;
    } else {
      await finish(job.id, n, now, "UNCERTAIN", `Discord returned ${response.status}. Check the channel.`);
    }
  }
  return confirmed;
}
