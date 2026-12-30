import "server-only";
import { and, asc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { requireAdminProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { chapter, chapterRelease as timing, novel, notificationDelivery as delivery, releaseEvent } from "@/lib/db/schema";
import { releaseStatus } from "@/lib/db/releases";

export async function releaseMonitor() {
  await requireAdminProfile();
  const pending = await db.select({
    id: chapter.id, serial: chapter.serial, novelId: novel.id, title: novel.title,
    due: timing.scheduledAt, unlock: timing.publicAt,
    eligible: sql<Date>`greatest(${timing.scheduledAt}, (select max(r."releasedAt")
      from "Chapter" c join "ChapterRelease" r on r."chapterId" = c.id
      where c."novelId" = ${novel.id} and c.serial < ${chapter.serial}))`.mapWith(timing.releasedAt),
  }).from(timing).innerJoin(chapter, eq(timing.chapterId, chapter.id))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(or(and(isNull(timing.releasedAt), isNotNull(timing.scheduledAt)),
      and(isNotNull(timing.publicAt), isNull(timing.unlockedAt))))
    .orderBy(asc(sql`coalesce(${timing.publicAt}, ${timing.scheduledAt})`));
  const blockers = new Map<number, Awaited<ReturnType<typeof releaseStatus>>>();
  for (const row of pending) {
    if (!row.unlock && !blockers.has(row.novelId)) blockers.set(row.novelId, await releaseStatus(row.novelId));
  }
  const issues = await db.select({
    id: delivery.id, channel: delivery.channel, status: delivery.status, detail: delivery.detail,
    title: novel.title, serial: chapter.serial,
  }).from(delivery).innerJoin(releaseEvent, eq(delivery.eventId, releaseEvent.id))
    .innerJoin(chapter, eq(chapter.id, releaseEvent.chapterId)).innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(or(eq(delivery.status, "UNCERTAIN"), eq(delivery.status, "DISABLED"),
      and(sql`${delivery.status} in ('PENDING','SENDING')`,
        sql`${releaseEvent.occurredAt} <= now() - interval '4 minutes'`))).limit(50);
  const now = new Date();
  const queue = pending.map(row => {
    const due = row.unlock ?? row.due!;
    const blocker = blockers.get(row.novelId);
    const block = !row.unlock && due <= now && blocker && blocker.serial <= row.serial ? blocker.reason : null;
    const late = !block && now.getTime() - (row.unlock ?? row.eligible).getTime() >= 240000;
    return { ...row, due, block, late };
  });
  return { pending: queue, issues };
}
