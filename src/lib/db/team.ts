// All callers obtain the actor from Supabase on the server. These private
// queries deliberately bypass shared caches, including Redis role hints.
import { and, asc, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from ".";
import { chapter, chapterRevision as revision, novel, novelAssignment as assignment,
  profile, teamInvite as invite } from "./schema";

export type Invitation = Pick<typeof invite.$inferInsert, "email" | "role" | "novelId">;
export class TeamError extends Error {}

const moderatorGrant = (id: string) => and(
  eq(invite.acceptedBy, id), eq(invite.role, "MODERATOR"),
  isNotNull(invite.acceptedAt), isNull(invite.revokedAt)
);

export async function workspaceAccess(id: string) {
  const [row] = await db.select({
    admin: sql<boolean>`${profile.role} = 'ADMIN'`,
    moderator: sql<boolean>`exists (select 1 from ${invite} where ${moderatorGrant(id)})`,
    contributor: sql<boolean>`exists (select 1 from ${assignment} where ${assignment.profileId} = ${id})`,
  }).from(profile).where(eq(profile.id, id));
  return row;
}

export async function teamOverview() {
  return Promise.all([
    db.select({ id: novel.id, title: novel.title }).from(novel).orderBy(asc(novel.title)),
    db.select({ invite, title: novel.title }).from(invite)
      .leftJoin(novel, eq(novel.id, invite.novelId)).orderBy(desc(invite.createdAt)),
  ]);
}

const pending = (email: string) => and(
  eq(invite.email, email), isNull(invite.acceptedAt), isNull(invite.revokedAt),
  gt(invite.expiresAt, sql`clock_timestamp()`)
);

export async function inbox(email: string) {
  return db.select({ id: invite.id, role: invite.role, title: novel.title, expires: invite.expiresAt })
    .from(invite).leftJoin(novel, eq(invite.novelId, novel.id)).where(pending(email));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockAdmin(tx: Transaction, id: string) {
  const [admin] = await tx.select({ id: profile.id }).from(profile)
    .where(and(eq(profile.id, id), eq(profile.role, "ADMIN"))).for("share");
  if (!admin) throw new TeamError("Administrator access required.");
}

export function createInvite(adminId: string, input: Invitation) {
  return db.transaction(async tx => {
    await lockAdmin(tx, adminId);
    const email = input.email.trim().toLowerCase();
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);
    const [existing] = await tx.select({ id: invite.id }).from(invite).where(and(
      eq(invite.email, email), eq(invite.role, input.role),
      input.novelId == null ? isNull(invite.novelId) : eq(invite.novelId, input.novelId),
      isNull(invite.revokedAt),
      or(gt(invite.expiresAt, sql`now()`), isNotNull(invite.acceptedBy))
    ));
    if (existing) throw new TeamError("This invitation or assignment is already active.");
    const [created] = await tx.insert(invite).values({
      email, role: input.role, novelId: input.novelId, invitedBy: adminId,
      expiresAt: sql`now() + interval '7 days'`,
    }).returning({ id: invite.id });
    return created.id;
  });
}

export function acceptInvite(id: string, userId: string, verifiedEmail: string) {
  return db.transaction(async tx => {
    // Claim once, and roll back the claim if the assignment cannot be created.
    const [accepted] = await tx.update(invite)
      .set({ acceptedAt: sql`now()`, acceptedBy: userId })
      .where(and(eq(invite.id, id), pending(verifiedEmail),
        sql`exists (select 1 from ${profile} where ${profile.id} = ${userId}
          and lower(${profile.email}) = ${verifiedEmail})`))
      .returning({ role: invite.role, novelId: invite.novelId });
    if (!accepted) throw new TeamError("Invitation unavailable. Check your verified email or request a new invitation.");
    if (accepted.novelId !== null) {
      const added = await tx.insert(assignment).values({
        profileId: userId, novelId: accepted.novelId, role: accepted.role, inviteId: id,
      }).onConflictDoNothing().returning({ id: assignment.inviteId });
      if (!added.length) throw new TeamError("You already have this assignment.");
    }
    return accepted.role;
  });
}

export function revokeInvite(adminId: string, id: string) {
  return db.transaction(async tx => {
    await lockAdmin(tx, adminId);
    const [revoked] = await tx.update(invite).set({ revokedAt: sql`now()`, revokedBy: adminId })
      .where(and(eq(invite.id, id), isNull(invite.revokedAt)))
      .returning({ userId: invite.acceptedBy });
    if (!revoked) throw new TeamError("This invitation is no longer active.");
    await tx.delete(assignment).where(eq(assignment.inviteId, id));
    return revoked.userId;
  });
}

export function assignedNovels(userId: string) {
  return db.select({ id: novel.id, title: novel.title, role: assignment.role })
    .from(assignment).innerJoin(novel, eq(assignment.novelId, novel.id))
    .where(eq(assignment.profileId, userId)).orderBy(asc(novel.title));
}

// A translator can start a correction on a live chapter. Editors only see
// submissions on their own series that they did not help write.
export function workQueue(userId: string) {
  return db.select({
    id: chapter.id, novelId: chapter.novelId, title: revision.title, serial: chapter.serial,
    role: assignment.role, state: revision.state, published: chapter.publishedAt,
  }).from(assignment).innerJoin(chapter, eq(chapter.novelId, assignment.novelId))
    .innerJoin(revision, and(eq(revision.chapterId, chapter.id),
      sql`${revision.number} = (select max(r.number) from "ChapterRevision" r where r."chapterId" = ${chapter.id})`))
    .where(and(eq(assignment.profileId, userId), or(eq(assignment.role, "TRANSLATOR"),
      and(eq(revision.state, "IN_REVIEW"), sql`${userId} <> all(${revision.contributors})`))))
    .orderBy(asc(chapter.serial));
}
