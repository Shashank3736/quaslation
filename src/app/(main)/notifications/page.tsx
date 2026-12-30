import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { notification, novel, chapter, releaseEvent } from "@/lib/db/schema";

async function markRead(form: FormData) {
  "use server";
  const actor = await getCurrentProfile();
  if (!actor) return;
  await db.update(notification).set({ readAt: new Date() }).where(and(
    eq(notification.profileId, actor.id), eq(notification.id, Number(form.get("id"))), isNull(notification.readAt)));
  revalidatePath("/notifications");
}

export default async function Inbox() {
  const actor = await getCurrentProfile();
  if (!actor) redirect("/auth/sign-in?next=/notifications");
  const items = await db.select({
    id: notification.id, date: notification.createdAt, read: notification.readAt,
    title: novel.title, slug: novel.slug,
    count: sql<number>`count(*)::int`,
    first: sql<string>`(array_agg(${chapter.slug} order by ${chapter.serial}))[1]`,
  }).from(notification).innerJoin(novel, eq(novel.id, notification.novelId))
    .innerJoin(releaseEvent, and(eq(releaseEvent.batch, notification.batch), eq(releaseEvent.kind, "MEMBERS")))
    .innerJoin(chapter, eq(chapter.id, releaseEvent.chapterId))
    .where(eq(notification.profileId, actor.id)).groupBy(notification.id, novel.id)
    .orderBy(desc(notification.createdAt)).limit(100);
  return <section className="mx-auto my-8 max-w-2xl space-y-5">
    <h1 className="text-3xl font-bold">Notifications</h1>
    {!items.length && <p>No new releases from followed novels yet.</p>}
    {items.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
      <Link href={`/novels/${item.slug}/${item.first}`} className="hover:underline">
        <strong>{item.title}</strong>
        <p>{item.count} new {item.count === 1 ? "chapter" : "chapters"} · {item.date.toUTCString()}</p>
      </Link>
      {!item.read && <form action={markRead}><Button size="sm" name="id" value={item.id}>Mark read</Button></form>}
    </article>)}
  </section>;
}
