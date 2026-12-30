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

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Your library</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3rem]">Notifications</h1>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base sm:leading-7">
          New chapter alerts from novels you follow.
        </p>
      </div>

      {!items.length ? (
        <div className="mt-8 rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-8 text-center dark:border-[#34323F] dark:bg-[#1B1A22]">
          <h2 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">No notifications yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
            Follow novels you enjoy and new release alerts will appear here.
          </p>
          <Link href="/novels" className="mt-5 inline-flex items-center rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">
            Browse the catalog
          </Link>
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-4">
          {items.map(item => (
            <article key={item.id} className="flex flex-wrap items-start justify-between gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22]">
              <Link href={`/novels/${item.slug}/${item.first}`} className="min-w-0 flex-1 rounded-[2px] group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF]">
                    {item.title}
                  </h2>
                  {!item.read && <span className="inline-flex rounded-full bg-[#EAF2FF] px-2.5 py-1 text-[10px] font-semibold leading-none text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]">New</span>}
                </div>
                <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                  {item.count} new {item.count === 1 ? "chapter" : "chapters"} · <time dateTime={item.date.toISOString()}>{item.date.toUTCString()}</time>
                </p>
              </Link>
              {!item.read && (
                <form action={markRead}>
                  <Button size="sm" variant="editorialOutline" name="id" value={item.id}>Mark read</Button>
                </form>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
