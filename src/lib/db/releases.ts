import { randomUUID } from "node:crypto";
import { and, asc, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db } from ".";
import { chapter, chapterRelease as timing, chapterRevision, novel, notificationDelivery, releaseEvent, richText } from "./schema";
import { approvedRevision, lockChapter, permissions, type Snapshot, type Target, type Tx } from "./revisions";
import { TeamError } from "./team";
import { markdownToHtml, markdownToText } from "@/lib/utils";

const DAY = 86400000;
export const DEFAULT_DAYS = 7;

function checkDays(days: number) {
  if (!Number.isInteger(days) || days < 0 || days > 3650) throw new TeamError("Use 0 to 3650 days of early access.");
}

async function lockNovel(tx: Tx, novelId: number, admin?: string) {
  if (admin !== undefined && !(await permissions(tx, admin, novelId)).admin)
    throw new TeamError("Administrator access required.");
  const [row] = await tx.select({ slug: novel.slug }).from(novel).where(eq(novel.id, novelId)).for("update");
  if (!row) throw new TeamError("Novel unavailable.");
  return row;
}

// The unique selected flag on ChapterRevision is the schedule's pointer.
// Replacing it takes the same novel lock and never changes the intended time.
export function scheduleRevision(actor: string, target: Target, expected: Snapshot, date: Date | null, days: number) {
  checkDays(days);
  return db.transaction(async tx => {
    await lockNovel(tx, target.novelId, actor);
    const identity = await lockChapter(tx, target);
    const row = await approvedRevision(tx, target, expected);
    if (identity.publishedAt || !row.selected) throw new TeamError("Select an approved, unreleased revision first.");
    if (!date) {
      await tx.delete(timing).where(and(eq(timing.chapterId, identity.id), isNull(timing.releasedAt)));
      return;
    }
    if (!Number.isFinite(date.getTime())) throw new TeamError("Enter a valid UTC time.");
    const values = { scheduledAt: date, delayDays: days };
    await tx.insert(timing).values({ chapterId: identity.id, ...values })
      .onConflictDoUpdate({ target: timing.chapterId, set: values });
  });
}

async function enqueue(tx: Tx, chapterId: number, kind: typeof releaseEvent.$inferInsert.kind, batch: string, now: Date, historical = false) {
  const [event] = await tx.insert(releaseEvent).values({ chapterId, kind, batch, occurredAt: now })
    .returning({ id: releaseEvent.id });
  await tx.insert(notificationDelivery).values({ eventId: event.id, channel: "CACHE", nextAttempt: now });
  // Migrated releases still need a cache refresh when their original deadline arrives.
  if (kind === "PUBLIC" && !historical) await tx.insert(notificationDelivery)
    .values({ eventId: event.id, channel: "DISCORD", nextAttempt: now });
}

async function unlock(tx: Tx, id: number, at: Date, now: Date, batch: string) {
  const [changed] = await tx.update(timing).set({ publicAt: at, unlockedAt: now })
    .where(and(eq(timing.chapterId, id), isNotNull(timing.releasedAt), isNull(timing.unlockedAt)))
    .returning({ historical: timing.historical });
  if (!changed) return false;
  await tx.update(chapter).set({ premium: false }).where(eq(chapter.id, id));
  await enqueue(tx, id, "PUBLIC", batch, now, changed.historical);
  return true;
}

export function unlockChapter(actor: string, target: Target) {
  return db.transaction(async tx => {
    await lockNovel(tx, target.novelId, actor);
    const identity = await lockChapter(tx, target);
    const [row] = await tx.select().from(timing).where(eq(timing.chapterId, identity.id));
    if (!row?.publicAt || row.unlockedAt) return false;
    const now = new Date();
    return unlock(tx, identity.id, row.publicAt < now ? row.publicAt : now, now, randomUUID());
  });
}

async function project(tx: Tx, identity: typeof chapter.$inferSelect, row: typeof chapterRevision.$inferSelect, now: Date, days: number) {
  const [html, text] = await Promise.all([markdownToHtml(row.markdown), markdownToText(row.markdown)]);
  await tx.update(richText).set({ markdown: row.markdown, html, text }).where(eq(richText.id, identity.richTextId));
  await tx.update(chapter).set({
    title: row.title, updatedAt: now,
    ...(identity.publishedAt ? {} : { publishedAt: now, premium: days > 0 }),
  }).where(eq(chapter.id, identity.id));
  await tx.update(chapterRevision).set({ live: false })
    .where(and(eq(chapterRevision.chapterId, identity.id), eq(chapterRevision.live, true)));
  await tx.update(chapterRevision).set({ live: true }).where(eq(chapterRevision.id, row.id));
}

type Manual = { actor: string; target: Target; expected: Snapshot; days?: number };

async function queue(tx: Tx, novelId: number) {
  return tx.select({
    id: chapter.id, serial: chapter.serial, published: chapter.publishedAt,
    due: timing.scheduledAt, days: timing.delayDays,
    revisionId: chapterRevision.id, version: chapterRevision.version,
  }).from(chapter).leftJoin(timing, eq(timing.chapterId, chapter.id))
    .leftJoin(chapterRevision, and(eq(chapterRevision.chapterId, chapter.id), eq(chapterRevision.selected, true)))
    .where(eq(chapter.novelId, novelId)).orderBy(asc(chapter.serial));
}

type Position = Awaited<ReturnType<typeof queue>>[number];

export function positionError(previous: number | undefined, serial: number) {
  if (previous === undefined || serial === previous + 1) return null;
  return serial === previous ? `Duplicate position ${previous}.` : `Missing position ${previous + 1}.`;
}

function blocker(row: Position, previous: number | undefined, now: Date, manual: boolean) {
  const gap = positionError(previous, row.serial);
  if (gap) return gap;
  if (row.published) return null;
  if (!row.revisionId) return `Publish chapter ${row.serial} first. Select an approved revision.`;
  if (!manual && !row.due) return `Publish chapter ${row.serial} first. No release time set.`;
  if (!manual && row.due && row.due > now) return `Chapter ${row.serial} is scheduled for ${row.due.toISOString()}.`;
  return null;
}

async function runNovel(novelId: number, manual?: Manual, clock?: Date) {
  return db.transaction(async tx => {
    await lockNovel(tx, novelId, manual?.actor);
    const now = clock ?? new Date();
    const batch = randomUUID();
    const released: number[] = [];
    let unlocked = 0;
    let correction = false;
    let blocked: string | null = null;

    if (manual) {
      const identity = await lockChapter(tx, manual.target);
      const selected = await approvedRevision(tx, manual.target, manual.expected);
      if (!selected.selected || selected.live) throw new TeamError("Selection changed or already live.");
      if (identity.publishedAt) {
        await project(tx, identity, selected, now, 0);
        await tx.update(timing).set({ revisedAt: now }).where(eq(timing.chapterId, identity.id));
        await enqueue(tx, identity.id, "CORRECTION", batch, now);
        correction = true;
      }
    }

    // A pending correction never participates in first-release ordering.
    const deadlines = await tx.select({ id: chapter.id, deadline: timing.publicAt }).from(timing)
      .innerJoin(chapter, eq(chapter.id, timing.chapterId))
      .where(and(eq(chapter.novelId, novelId), isNull(timing.unlockedAt), lte(timing.publicAt, now)))
      .orderBy(asc(chapter.serial));
    for (const row of deadlines) {
      if (row.deadline && await unlock(tx, row.id, row.deadline, now, batch)) unlocked++;
    }

    let previous: number | undefined;
    for (const item of await queue(tx, novelId)) {
      const immediate = manual?.target.chapterId === item.id;
      blocked = blocker(item, previous, now, immediate);
      if (blocked) break;
      previous = item.serial;
      if (item.published) continue;
      const target = { novelId, chapterId: item.id };
      const identity = await lockChapter(tx, target);
      const row = await approvedRevision(tx, target, { revisionId: item.revisionId!, version: item.version! });
      const days = (immediate ? manual?.days : undefined) ?? item.days ?? DEFAULT_DAYS;
      const deadline = new Date(now.getTime() + days * DAY);
      await project(tx, identity, row, now, days);
      const record = { releasedAt: now, publicAt: deadline, delayDays: days };
      await tx.insert(timing).values({ chapterId: item.id, ...record })
        .onConflictDoUpdate({ target: timing.chapterId, set: record });
      await enqueue(tx, item.id, "MEMBERS", batch, now);
      released.push(item.id);
      if (!days && await unlock(tx, item.id, deadline, now, batch)) unlocked++;
    }
    if (manual && !correction && !released.includes(manual.target.chapterId))
      throw new TeamError(blocked ?? "Chapter unavailable.");
    if (released.length) {
      await tx.execute(sql`INSERT INTO "Notification" ("profileId", "novelId", batch)
        SELECT "profileId", "novelId", ${batch}::uuid FROM "NovelFollow"
        WHERE "novelId" = ${novelId} ON CONFLICT DO NOTHING`);
    }
    return { released, unlocked, correction, blocked };
  });
}

export function releaseRevision(actor: string, target: Target, expected: Snapshot, days?: number) {
  if (days !== undefined) checkDays(days);
  return runNovel(target.novelId, { actor, target, expected, days });
}

export async function runDueReleases(clock?: Date) {
  const now = clock ?? new Date();
  const novels = await db.selectDistinct({ id: chapter.novelId }).from(timing)
    .innerJoin(chapter, eq(chapter.id, timing.chapterId)).where(or(
      and(isNull(timing.releasedAt), lte(timing.scheduledAt, now)),
      and(isNull(timing.unlockedAt), lte(timing.publicAt, now))
    ));
  let released = 0, unlocked = 0, failed = 0;
  for (const book of novels) {
    try {
      const result = await runNovel(book.id, undefined, clock);
      released += result.released.length;
      unlocked += result.unlocked;
    } catch {
      console.error("Release transaction failed for novel", book.id);
      failed++;
    }
  }
  return { released, unlocked, failed };
}

// Report the first obstacle only for chapters at or beyond that position.
export async function releaseStatus(novelId: number) {
  return db.transaction(async tx => {
    const rows = await queue(tx, novelId);
    let previous: number | undefined;
    const now = new Date();
    for (const item of rows) {
      const reason = blocker(item, previous, now, false);
      if (reason) return { serial: item.serial, reason };
      previous = item.serial;
    }
    return null;
  });
}
