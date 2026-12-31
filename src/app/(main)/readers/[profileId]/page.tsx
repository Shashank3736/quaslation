import Link from "next/link";
import { notFound } from "next/navigation";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { hasPublishedChapter } from "@/lib/db/catalog";
import { chapter, chapterRelease, comment, novel, novelFavorite, review } from "@/lib/db/schema";
import { publicProfile } from "@/lib/public-profile";

export default async function ReaderProfilePage({ params }: { params: Promise<{ profileId: string }> }) {
  const { profileId } = await params;
  const viewer = await getCurrentProfile();
  const owner = await publicProfile(profileId);
  if (!owner) notFound();
  const self = viewer?.id === owner.userId;
  const [favorites, reviews, stats] = await Promise.all([
    owner.favoritesPublic || self ? db.select({ id: novel.id, slug: novel.slug, title: novel.title })
      .from(novelFavorite).innerJoin(novel, eq(novel.id, novelFavorite.novelId))
      .where(and(eq(novelFavorite.profileId, owner.userId), hasPublishedChapter()))
      .orderBy(desc(novelFavorite.createdAt)).limit(100) : Promise.resolve([]),
    owner.reviewsPublic || self ? db.select({ id: review.id, title: novel.title, slug: novel.slug,
      rating: review.rating, ratingRemoved: review.ratingRemoved, content: review.content,
      updatedAt: review.updatedAt, hidden: review.isHidden })
      .from(review).innerJoin(novel, eq(novel.id, review.novelId))
      .where(and(eq(review.profileId, owner.userId), self ? undefined : eq(review.isHidden, false)))
      .orderBy(desc(review.updatedAt)).limit(100) : Promise.resolve([]),
    owner.statsPublic || self ? Promise.all([
      db.select({ total: count() }).from(comment).innerJoin(chapter, eq(chapter.id, comment.chapterId))
        .innerJoin(chapterRelease, eq(chapterRelease.chapterId, chapter.id))
        .where(and(eq(comment.userId, owner.userId), eq(comment.isHidden, false), sql`${chapterRelease.publicAt} <= now()`)),
      db.select({ total: count() }).from(review).where(and(eq(review.profileId, owner.userId), eq(review.isHidden, false))),
      db.select({ total: count() }).from(novelFavorite).innerJoin(novel, eq(novel.id, novelFavorite.novelId))
        .where(and(eq(novelFavorite.profileId, owner.userId), hasPublishedChapter())),
    ]) : Promise.resolve(null),
  ]);
  const metrics = stats ? [
    { label: "Comments", value: stats[0][0]?.total ?? 0 },
    { label: "Reviews", value: stats[1][0]?.total ?? 0 },
    { label: "Favorites", value: stats[2][0]?.total ?? 0 },
  ] : [];
  const linkClass = "rounded-[2px] font-semibold underline-offset-4 hover:text-[#3F52CE] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]";

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-10 sm:px-6 sm:py-14">
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {owner.avatarUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={owner.avatarUrl} alt={`${owner.displayName}'s avatar`} referrerPolicy="no-referrer" className="size-24 shrink-0 rounded-full border border-[#E4DDD3] object-cover dark:border-[#302E3A]" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Reader profile</p>
            <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.35rem] font-medium leading-[1.05] tracking-[-0.03em] sm:text-[2.8rem]">{owner.displayName}</h1>
            {owner.bio && <p className="mt-3 whitespace-pre-wrap text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{owner.bio}</p>}
          </div>
        </div>
      </Card>

      <div className="mt-6 flex flex-col gap-6">
        {owner.favoritesPublic && (
          <Card className="p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Favorite novels</h2>
            {!favorites.length ? <p className="mt-3 text-sm text-[#655F6D] dark:text-[#AAA5B7]">No favorite novels shared.</p> : (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {favorites.map(book => <li key={book.id}>
                  <Link className="block rounded-[4px] border border-[#E4DDD3] bg-[#FBF8F3] p-3.5 font-[family-name:var(--font-newsreader)] text-lg font-semibold leading-snug transition-colors hover:border-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#14131A] dark:hover:border-[#93A5FF] dark:focus-visible:outline-[#93A5FF]" href={`/novels/${book.slug}`}>{book.title}</Link>
                </li>)}
              </ul>
            )}
          </Card>
        )}

        {owner.statsPublic && metrics.length > 0 && (
          <Card className="p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Community activity</h2>
            <dl className="mt-4 grid grid-cols-3 gap-3">
              {metrics.map(metric => <div key={metric.label} className="flex flex-col-reverse gap-1 rounded-[4px] border border-[#E4DDD3] bg-[#FBF8F3] p-4 dark:border-[#302E3A] dark:bg-[#14131A]">
                <dt className="text-xs text-[#655F6D] dark:text-[#AAA5B7]">{metric.label}</dt>
                <dd className="font-[family-name:var(--font-newsreader)] text-3xl font-medium tabular-nums">{metric.value}</dd>
              </div>)}
            </dl>
          </Card>
        )}

        {owner.reviewsPublic && (
          <Card className="p-5 sm:p-6">
            <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Reviews</h2>
            {!reviews.length ? <p className="mt-3 text-sm text-[#655F6D] dark:text-[#AAA5B7]">No reviews shared.</p> : (
              <div className="mt-4 flex flex-col gap-5">
                {reviews.map(row => <article key={row.id} className="border-t border-[#E7E0D6] pt-4 first:border-t-0 first:pt-0 dark:border-[#272531]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link className={`${linkClass} font-[family-name:var(--font-newsreader)] text-lg`} href={`/novels/${row.slug}`}>{row.title}</Link>
                    <span className="text-xs font-semibold text-[#8F4A22] dark:text-[#FFC5A3]">{row.ratingRemoved ? "Rating removed" : `${row.rating} / 5`}{row.hidden && <Badge className="ml-2" variant="secondary">Hidden</Badge>}</span>
                  </div>
                  {row.content && <p className="mt-2 whitespace-pre-wrap text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{row.content}</p>}
                </article>)}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
