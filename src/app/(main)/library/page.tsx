import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { chapter, libraryEntry, novel, novelFollow, readingActivity } from "@/lib/db/schema";
import { ContinueReading } from "@/components/reader/library";
import { SaveBook } from "@/components/reader/save-book";
import { FollowNovelButton } from "@/components/shared/follow-novel-button";

export const metadata = { title: "Your library", robots: { index: false } };

async function Collections({ owner }: { owner: string }) {
  const columns = { id: novel.id, title: novel.title, slug: novel.slug };
  const [saved, follows, statRows] = await Promise.all([
    db.select(columns).from(libraryEntry).innerJoin(novel, eq(novel.id, libraryEntry.novelId))
      .where(eq(libraryEntry.profileId, owner)).orderBy(desc(libraryEntry.createdAt)),
    db.select(columns).from(novelFollow).innerJoin(novel, eq(novel.id, novelFollow.novelId))
      .where(eq(novelFollow.profileId, owner)).orderBy(desc(novelFollow.createdAt)),
    db.select({ books: sql<number>`count(distinct ${chapter.novelId})::int`,
      chapters: sql<number>`count(*)::int`, recent: sql<number>`count(*) filter (where ${readingActivity.lastReadAt} >= now() - interval '7 days')::int` })
      .from(readingActivity).innerJoin(chapter, eq(chapter.id, readingActivity.chapterId))
      .where(eq(readingActivity.profileId, owner)),
  ]);
  const stats = statRows[0] ?? { books: 0, chapters: 0, recent: 0 };
  const metrics = [
    { label: "Novels started", value: stats.books },
    { label: "Chapters visited", value: stats.chapters },
    { label: "Chapters this week", value: stats.recent },
  ];

  return <>
    <section aria-labelledby="activity-heading" className="border-b border-[#E7E0D6] bg-[#F5F1EB] dark:border-[#272531] dark:bg-[#17161D]">
      <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <h2 id="activity-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
          Private reading activity
        </h2>
        <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {metrics.map(metric => <div key={metric.label} className="flex flex-col-reverse gap-1 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22]">
            <dt className="text-xs font-medium text-[#746D7D] dark:text-[#A8A3B5]">{metric.label}</dt>
            <dd className="font-[family-name:var(--font-newsreader)] text-4xl font-medium leading-none tabular-nums text-[#1D1A24] dark:text-[#F3EFE7]">{metric.value}</dd>
          </div>)}
        </dl>
        <p className="mt-4 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
          Only you can see these counts. Rereading a chapter counts once. Weekly activity covers the last seven days.
        </p>
      </div>
    </section>

    <section aria-label="Your collections" className="bg-[#FBF8F3] dark:bg-[#111015]">
      <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:px-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
              Saved novels
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Save a novel from its page without turning on alerts.</p>
          </div>
          {saved.length > 0 ? <div className="flex flex-col border-t border-[#E7E0D6] dark:border-[#272531]">
            {saved.map(book => <div key={book.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D6] py-4 dark:border-[#272531]">
              <Link href={`/novels/${book.slug}`} className="min-w-0 rounded-[2px] font-[family-name:var(--font-newsreader)] text-lg font-semibold leading-snug transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">
                {book.title}
              </Link>
              <SaveBook owner={owner} novelId={book.id} saved />
            </div>)}
          </div> : <div className="rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-6 text-sm leading-6 text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
            No saved novels yet. <Link href="/novels" className="rounded-[2px] font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">Browse the catalog</Link>
          </div>}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
              Following
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
              New chapter alerts appear in <Link href="/notifications" className="rounded-[2px] font-semibold text-[#3F52CE] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">Notifications</Link>. Unfollow to stop them.
            </p>
          </div>
          {follows.length > 0 ? <div className="flex flex-col border-t border-[#E7E0D6] dark:border-[#272531]">
            {follows.map(book => <div key={book.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E0D6] py-4 dark:border-[#272531]">
              <Link href={`/novels/${book.slug}`} className="min-w-0 rounded-[2px] font-[family-name:var(--font-newsreader)] text-lg font-semibold leading-snug transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">
                {book.title}
              </Link>
              <FollowNovelButton novelId={book.id} slug={book.slug} label={book.title} following />
            </div>)}
          </div> : <div className="rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-6 text-sm leading-6 text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
            Not following any novels yet. <Link href="/novels" className="rounded-[2px] font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">Browse the catalog</Link>
          </div>}
        </div>
      </div>
    </section>
  </>;
}

export default async function Library() {
  const owner = (await getCurrentProfile())?.id ?? null;
  return (
    <div className="flex-1 bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <section aria-labelledby="library-heading" className="border-b border-[#E7E0D6] dark:border-[#272531]">
        <div className="mx-auto flex w-full max-w-[1024px] flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <h1 id="library-heading" className="text-balance font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3.25rem] lg:text-[3.5rem]">
              Your library
            </h1>
            {owner ? (
              <p className="mt-4 text-pretty text-base leading-7 text-[#625C6B] dark:text-[#B5B0C0] sm:text-lg sm:leading-8">
                Your reading positions and settings sync across devices.
              </p>
            ) : (
              <p className="mt-4 text-pretty text-base leading-7 text-[#625C6B] dark:text-[#B5B0C0] sm:text-lg sm:leading-8">
                Guest positions stay in this browser.{" "}
                <Link href="/auth/sign-in?next=/library" className="rounded-[2px] font-semibold text-[#3F52CE] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">
                  Sign in
                </Link>{" "}
                to import them and save novels.
              </p>
            )}
          </div>
          <Link href="/novels" className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF] lg:self-auto">
            Browse catalog <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <ContinueReading key={owner} owner={owner} variant="library" />
      {owner && <Collections owner={owner} />}
    </div>
  );
}
