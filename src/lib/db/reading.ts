import { and, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { db } from ".";
import { chapter, chapterRelease, chapterRevision, novel, profile, readerPreferences, readingActivity, readingProgress, richText } from "./schema";
import { defaults, isEarlier, resolvePassage, type AccountState, type Mutation } from "../reading";
import { passages } from "../passages";

function positions(client: Pick<typeof db, "select">, owner: string, novelId?: number) {
  return client.select({
    novelId: novel.id, title: novel.title, slug: novel.slug, thumbnail: novel.thumbnail, chapterSlug: chapter.slug,
    chapterId: chapter.id, number: chapter.number, serial: chapter.serial,
    revisionId: readingProgress.revisionId, paragraph: readingProgress.paragraph,
    anchor: readingProgress.anchor, percent: readingProgress.percent,
    version: readingProgress.version, updatedAt: readingProgress.updatedAt,
  }).from(readingProgress).innerJoin(chapter, eq(chapter.id, readingProgress.chapterId))
    .innerJoin(novel, eq(novel.id, chapter.novelId))
    .where(and(eq(readingProgress.profileId, owner), isNotNull(chapter.publishedAt),
      novelId ? eq(readingProgress.novelId, novelId) : undefined))
    .orderBy(desc(readingProgress.updatedAt));
}

export async function readAccount(owner: string, novelId?: number): Promise<AccountState> {
  const [rows, [prefs]] = await Promise.all([
    positions(db, owner, novelId),
    db.select().from(readerPreferences).where(eq(readerPreferences.profileId, owner)),
  ]);
  const novelIds = Array.from(new Set(rows.map(row => row.novelId)));
  const published = novelIds.length ? await db.select({
    novelId: chapter.novelId,
    serial: chapter.serial,
    slug: chapter.slug,
    title: chapter.title,
    number: chapter.number,
  }).from(chapter)
    .where(and(inArray(chapter.novelId, novelIds), isNotNull(chapter.publishedAt)))
    .orderBy(chapter.novelId, chapter.serial) : [];
  const byNovel = new Map<number, typeof published>();
  for (const row of published) {
    const list = byNovel.get(row.novelId);
    if (list) list.push(row);
    else byNovel.set(row.novelId, [row]);
  }
  return {
    entries: rows.map(row => {
      const next = byNovel.get(row.novelId)?.find(item => item.serial > row.serial);
      return {
        ...row,
        updatedAt: row.updatedAt.getTime(),
        nextChapter: next ? { slug: next.slug, title: next.title, number: next.number } : null,
      };
    }),
    settings: prefs?.settings ?? defaults, settingsVersion: prefs?.version ?? 0,
  };
}

export async function updateReader(owner: string, data: Mutation) {
  return db.transaction(async tx => {
    // Serialize even the first write (there may be no position row to lock yet).
    const [actor] = await tx.select({ id: profile.id }).from(profile).where(eq(profile.id, owner)).for("update");
    if (!actor) return "session";
    const version = data.version + 1;
    if (data.kind === "settings") {
      const [prefs] = await tx.select().from(readerPreferences).where(eq(readerPreferences.profileId, owner));
      if ((prefs?.version ?? 0) !== data.version) return "conflict";
      const values = { settings: data.settings, version };
      await tx.insert(readerPreferences).values({ profileId: owner, ...values })
        .onConflictDoUpdate({ target: readerPreferences.profileId, set: values });
      return "saved";
    }

    const { point, intent } = data;
    const importing = intent === "import" || intent === "replaceImport";
    const [current] = await tx.select({ serial: chapter.serial, revisionId: chapterRevision.id, html: richText.html })
      .from(chapter).innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
      .innerJoin(chapterRevision, and(eq(chapterRevision.chapterId, chapter.id), eq(chapterRevision.live, true)))
      .innerJoin(richText, eq(chapter.richTextId, richText.id))
      .where(and(eq(chapter.id, point.chapterId), eq(chapter.novelId, point.novelId),
        isNotNull(chapter.publishedAt), isNotNull(chapterRelease.releasedAt),
        importing ? lte(chapterRelease.publicAt, new Date()) : undefined)).for("share", { of: chapter });
    if (!current || (!importing && current.revisionId !== point.revisionId)) return "changed";
    const { anchors } = passages(current.html);
    const paragraph = resolvePassage(anchors, point, current.revisionId);
    if (paragraph < 0 || (!importing && paragraph !== point.paragraph)) return "changed";

    const [row] = await positions(tx, owner, point.novelId);
    if ((row?.version ?? 0) !== data.version || (row && intent === "import")) return "conflict";
    if (!importing) {
      await tx.insert(readingActivity).values({ profileId: owner, chapterId: point.chapterId })
        .onConflictDoUpdate({ target: [readingActivity.profileId, readingActivity.chapterId], set: { lastReadAt: new Date() } });
    }
    const saved = row && { ...row, updatedAt: row.updatedAt.getTime() };
    if (intent === "read" && isEarlier(saved, current.serial, point)) return "reread";
    const values = { ...point, revisionId: current.revisionId, paragraph, version, updatedAt: new Date() };
    await tx.insert(readingProgress).values({ ...values, profileId: owner })
      .onConflictDoUpdate({ target: [readingProgress.profileId, readingProgress.novelId], set: values });
    return "saved";
  });
}
