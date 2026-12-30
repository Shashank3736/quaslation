import Link from "next/link";
import { notFound } from "next/navigation";
import { and, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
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
      .where(and(eq(novelFavorite.profileId, owner.userId), isNotNull(novel.publishedAt)))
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
      db.select({ total: count() }).from(novelFavorite).where(eq(novelFavorite.profileId, owner.userId)),
    ]) : Promise.resolve(null),
  ]);

  return <section className="mx-auto my-8 max-w-3xl space-y-5">
    <Card className="space-y-3 p-6">
      <p className="text-sm text-muted-foreground">Reader profile</p>
      <h1 className="text-3xl font-bold">{owner.displayName}</h1>
      {/* Dynamic HTTPS avatars come from user-selected hosts, so keep them browser-loaded instead of expanding the optimizer host allowlist. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {owner.avatarUrl && <img src={owner.avatarUrl} alt={`${owner.displayName}'s avatar`} referrerPolicy="no-referrer" className="h-20 w-20 rounded-full object-cover" />}
      {owner.bio && <p className="whitespace-pre-wrap">{owner.bio}</p>}
    </Card>

    {owner.favoritesPublic && <Card className="space-y-3 p-5">
      <h2 className="text-xl font-bold">Favorite novels</h2>
      {!favorites.length ? <p className="text-sm text-muted-foreground">No favorite novels shared.</p> :
        <ul className="grid gap-2 sm:grid-cols-2">{favorites.map(book => <li key={book.id}>
          <Link className="block rounded border p-3 font-semibold underline" href={`/novels/${book.slug}`}>{book.title}</Link>
        </li>)}</ul>}
    </Card>}

    {owner.reviewsPublic && <Card className="space-y-3 p-5">
      <h2 className="text-xl font-bold">Reviews</h2>
      {!reviews.length ? <p className="text-sm text-muted-foreground">No reviews shared.</p> :
        <div className="space-y-3">{reviews.map(row => <article key={row.id} className="space-y-2 border-t pt-3">
          <Link className="font-semibold underline" href={`/novels/${row.slug}`}>{row.title}</Link>
          <p className="text-sm">{row.ratingRemoved ? "Rating removed" : `${row.rating} / 5`}{row.hidden && <Badge className="ml-2" variant="secondary">Hidden</Badge>}</p>
          {row.content && <p className="whitespace-pre-wrap">{row.content}</p>}
        </article>)}</div>}
    </Card>}

    {owner.statsPublic && stats && <Card className="space-y-3 p-5">
      <h2 className="text-xl font-bold">Community activity</h2>
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div><dt className="text-sm text-muted-foreground">Comments</dt><dd className="text-2xl font-bold">{stats[0][0]?.total ?? 0}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Reviews</dt><dd className="text-2xl font-bold">{stats[1][0]?.total ?? 0}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Favorites</dt><dd className="text-2xl font-bold">{stats[2][0]?.total ?? 0}</dd></div>
      </dl>
    </Card>}
  </section>;
}
