import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from ".";
import { chapter, chapterRelease, chapterRevision as revision, novel, novelAssignment, novelGlossary, profile, revisionReview, translationProvider } from "./schema";
import { TeamError } from "./team";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Revision = typeof revision.$inferSelect;
export type Target = { novelId: number; chapterId: number };
export type Snapshot = { revisionId: number; version: number };
export type DraftInput = Pick<Revision, "title" | "markdown" | "sourceRef" | "sourceText">;

export class RevisionConflict extends TeamError {
  constructor(readonly current: DraftInput & { number: number; version: number }) {
    super("This version changed. Compare both copies before reloading.");
  }
}

export async function permissions(tx: Tx, actor: string, novelId: number) {
  const [account] = await tx.select({ role: profile.role }).from(profile)
    .where(eq(profile.id, actor)).for("share");
  if (!account) throw new TeamError("Sign in again.");
  const admin = account.role === "ADMIN";
  const assignments = admin ? [] : await tx.select({ role: novelAssignment.role }).from(novelAssignment)
    .where(and(eq(novelAssignment.profileId, actor), eq(novelAssignment.novelId, novelId))).for("share");
  return {
    admin,
    write: admin || assignments.some(row => row.role === "TRANSLATOR"),
    review: admin || assignments.some(row => row.role === "EDITOR"),
  };
}

const independent = (row: Revision, actor: string) =>
  row.authorId !== actor && !row.contributors.includes(actor);

const chapterWhere = (target: Target) =>
  and(eq(chapter.id, target.chapterId), eq(chapter.novelId, target.novelId));

export async function lockChapter(tx: Tx, target: Target) {
  const [row] = await tx.select().from(chapter).where(chapterWhere(target)).for("update");
  if (!row) throw new TeamError("Chapter unavailable.");
  return row;
}

async function latest(tx: Tx, chapterId: number) {
  const [row] = await tx.select().from(revision).where(eq(revision.chapterId, chapterId))
    .orderBy(desc(revision.number)).limit(1);
  if (!row) throw new TeamError("Missing revision history. Check the migration.");
  return row;
}

function assertCurrent(row: Revision, expected: Snapshot) {
  if (row.id !== expected.revisionId || row.version !== expected.version) {
    const { title, markdown, sourceRef, sourceText, number, version } = row;
    throw new RevisionConflict({ title, markdown, sourceRef, sourceText, number, version });
  }
}

export async function revisionWorkspace(actor: string, chapterId: number, novelId?: number) {
  return db.transaction(async tx => {
    const [book] = await tx.select({ id: chapter.id, novelId: novel.id, novel: novel.title,
      serial: chapter.serial, publishedAt: chapter.publishedAt })
      .from(chapter).innerJoin(novel, eq(chapter.novelId, novel.id))
      .where(eq(chapter.id, chapterId)).for("share", { of: chapter });
    if (!book || (novelId !== undefined && book.novelId !== novelId)) return null;
    const rights = await permissions(tx, actor, book.novelId);
    if (!rights.write && !rights.review) return null;
    const author = alias(profile, "author");
    const reviewer = alias(profile, "reviewer");
    const rows = await tx.select({ revision, review: revisionReview, author: author.username, reviewer: reviewer.username })
      .from(revision)
      .leftJoin(revisionReview, eq(revisionReview.revisionId, revision.id))
      .leftJoin(author, eq(author.id, revision.authorId))
      .leftJoin(reviewer, eq(reviewer.id, revisionReview.reviewerId))
      .where(eq(revision.chapterId, chapterId)).orderBy(desc(revision.number));
    if (!rows.length) return null;
    const current = rows[0].revision;
    const canReview = rights.review && current.state === "IN_REVIEW" && (rights.admin || independent(current, actor));
    if (!rights.write && !canReview) return null;
    const [timing] = await tx.select().from(chapterRelease).where(eq(chapterRelease.chapterId, chapterId));
    const glossary = await tx.select({
      id: novelGlossary.id, sourceTerm: novelGlossary.sourceTerm,
      preferredTranslation: novelGlossary.preferredTranslation, note: novelGlossary.note,
    }).from(novelGlossary).where(eq(novelGlossary.novelId, book.novelId)).orderBy(novelGlossary.sourceTerm);
    const providers = await tx.select({
      id: translationProvider.id, name: translationProvider.name, kind: translationProvider.kind,
    }).from(translationProvider).where(eq(translationProvider.enabled, true)).orderBy(translationProvider.name);
    return {
      timing: rights.admin ? timing : undefined,
      glossary, providers,
      ...book, admin: rights.admin, canReview, canWrite: rights.write,
      history: rows.map(({ revision: r, review, author, reviewer }) => ({
        author, reviewer,
        id: r.id, number: r.number, version: r.version, title: r.title, markdown: r.markdown,
        sourceText: r.sourceText, sourceRef: r.sourceRef, state: r.state, selected: r.selected, live: r.live,
        own: r.authorId === actor, submittedAt: r.submittedAt, note: review?.note,
        reviewedAt: review?.createdAt,
      })),
    };
  });
}

export type Workspace = NonNullable<Awaited<ReturnType<typeof revisionWorkspace>>>;

export async function saveRevision(actor: string, target: Target, expected: Snapshot, input: DraftInput, submit: boolean) {
  return db.transaction(async tx => {
    const rights = await permissions(tx, actor, target.novelId);
    if (!rights.write) throw new TeamError("Access revoked. This draft was not saved.");
    await lockChapter(tx, target);
    const current = await latest(tx, target.chapterId);
    assertCurrent(current, expected);
    if (current.state === "IN_REVIEW") throw new TeamError("This submission is locked for review.");
    if (!input.title.trim()) throw new TeamError("Enter a chapter title.");
    if (!input.markdown.trim()) {
      if (submit) throw new TeamError("Enter a translation before requesting review.");
      if (!input.sourceText.trim()) throw new TeamError("Enter source text or a translation.");
    }
    const editing = current.state === "DRAFT";
    const contributors = editing || current.state === "CHANGES_REQUESTED" ? current.contributors : [];
    const values = {
      title: input.title, markdown: input.markdown, sourceText: input.sourceText, sourceRef: input.sourceRef,
      authorId: actor, contributors: [...new Set([...contributors, actor])],
      state: submit ? "IN_REVIEW" as const : "DRAFT" as const,
      submittedAt: submit ? new Date() : null, updatedAt: new Date(),
    };
    const [result] = editing
      ? await tx.update(revision).set({ ...values, version: current.version + 1 })
          .where(eq(revision.id, current.id)).returning()
      : await tx.insert(revision).values({ ...values, chapterId: target.chapterId, number: current.number + 1 }).returning();
    return result;
  });
}

export async function reviewRevision(actor: string, target: Target, expected: Snapshot, approve: boolean, note: string) {
  return db.transaction(async tx => {
    const rights = await permissions(tx, actor, target.novelId);
    if (!rights.review) throw new TeamError("Editor access required.");
    await lockChapter(tx, target);
    const row = await latest(tx, target.chapterId);
    // A stale review must never disclose a newer private draft.
    if (row.state !== "IN_REVIEW" || row.id !== expected.revisionId || row.version !== expected.version)
      throw new TeamError("The submission changed or has already been reviewed.");
    if (!rights.admin && !independent(row, actor)) throw new TeamError("Another editor must review this translation.");
    if (!approve && !note.trim()) throw new TeamError("Explain what needs to change.");
    await tx.insert(revisionReview).values({
      revisionId: row.id, version: row.version, reviewerId: actor, approved: approve, note: note.trim() || null,
    });
    await tx.update(revision).set({ state: approve ? "APPROVED" : "CHANGES_REQUESTED" })
      .where(eq(revision.id, row.id));
  });
}

export async function approvedRevision(tx: Tx, target: Target, expected: Snapshot) {
  const [row] = await tx.select({ revision }).from(revision)
    .innerJoin(revisionReview, and(eq(revisionReview.revisionId, revision.id),
      eq(revisionReview.version, revision.version), eq(revisionReview.approved, true)))
    .where(and(eq(revision.id, expected.revisionId), eq(revision.chapterId, target.chapterId),
      eq(revision.state, "APPROVED"), eq(revision.version, expected.version)));
  if (!row) throw new TeamError("Choose an approved revision of this chapter.");
  return row.revision;
}

export async function selectRevision(actor: string, target: Target, expected: Snapshot, previous: number | null) {
  return db.transaction(async tx => {
    if (!(await permissions(tx, actor, target.novelId)).admin) throw new TeamError("Administrator access required.");
    await tx.select({ id: novel.id }).from(novel).where(eq(novel.id, target.novelId)).for("update");
    await lockChapter(tx, target);
    const row = await approvedRevision(tx, target, expected);
    const selected = and(eq(revision.chapterId, target.chapterId), eq(revision.selected, true));
    const [old] = await tx.select({ id: revision.id }).from(revision).where(selected);
    if ((old?.id ?? null) !== previous) throw new TeamError("The release selection changed. Reload and check it.");
    await tx.update(revision).set({ selected: false }).where(selected);
    await tx.update(revision).set({ selected: true }).where(eq(revision.id, row.id));
  });
}
