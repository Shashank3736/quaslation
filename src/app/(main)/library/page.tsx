import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { chapter, libraryEntry, novel, novelFollow, readingActivity } from "@/lib/db/schema";
import { ContinueReading } from "@/components/reader/library";
import { SaveBook } from "@/components/reader/save-book";
import { FollowNovelButton } from "@/components/shared/follow-novel-button";

export const metadata = { title: "Your library", robots: { index: false } };

async function Collections({ owner }: { owner: string }) {
  const columns = { id: novel.id, title: novel.title, slug: novel.slug };
  const [saved, follows, [stats]] = await Promise.all([
    db.select(columns).from(libraryEntry).innerJoin(novel, eq(novel.id, libraryEntry.novelId))
      .where(eq(libraryEntry.profileId, owner)).orderBy(desc(libraryEntry.createdAt)),
    db.select(columns).from(novelFollow).innerJoin(novel, eq(novel.id, novelFollow.novelId))
      .where(eq(novelFollow.profileId, owner)).orderBy(desc(novelFollow.createdAt)),
    db.select({ books: sql<number>`count(distinct ${chapter.novelId})::int`,
      chapters: sql<number>`count(*)::int`, recent: sql<number>`count(*) filter (where ${readingActivity.lastReadAt} >= now() - interval '7 days')::int` })
      .from(readingActivity).innerJoin(chapter, eq(chapter.id, readingActivity.chapterId))
      .where(eq(readingActivity.profileId, owner)),
  ]);
  return <>
    <section>
      <h2 className="text-2xl font-semibold">Private reading activity</h2>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {[[stats.books, "Novels started"], [stats.chapters, "Chapters visited"], [stats.recent, "Chapters this week"]].map(([value, label]) =>
          <div key={label} className="flex flex-col-reverse rounded-xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-3xl font-semibold">{value}</dd>
          </div>)}
      </dl>
      <p className="mt-2 text-sm text-muted-foreground">Only you can see these counts. Rereading a chapter counts once. Weekly activity covers the last seven days.</p>
    </section>
    {([["Saved novels", saved], ["Following", follows]] as const).map(([title, books]) => <section key={title}>
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="my-3 text-muted-foreground">{books === saved ? "Save a novel from its page without turning on alerts." :
        <>New chapter alerts appear in <Link href="/notifications" className="underline">Notifications</Link>. Unfollow to stop them.</>}</p>
      {books.map(book => <div key={book.id} className="flex flex-wrap items-center justify-between gap-3 border-t py-4">
        <Link href={`/novels/${book.slug}`} className="font-medium hover:underline">{book.title}</Link>
        {books === saved ? <SaveBook owner={owner} novelId={book.id} saved /> :
          <FollowNovelButton novelId={book.id} slug={book.slug} label={book.title} following />}
      </div>)}
    </section>)}
  </>;
}

export default async function Library() {
  const owner = (await getCurrentProfile())?.id ?? null;
  return <div className="mx-auto my-10 max-w-4xl space-y-10">
    <header>
      <h1 className="text-4xl font-bold tracking-tight">Your library</h1>
      <p className="mt-3 text-muted-foreground">{owner ? "Your reading positions and settings sync across devices." :
        <>Guest positions stay in this browser. <Link className="underline" href="/auth/sign-in?next=/library">Sign in</Link> to import them and save novels.</>}</p>
    </header>
    <ContinueReading key={owner} owner={owner} library />
    {owner && <Collections owner={owner} />}
  </div>;
}
