import Link from "next/link";
import { and, avg, count, desc, eq } from "drizzle-orm";
import { Card } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { profileVisibility, review } from "@/lib/db/schema";
import { publicAuthors } from "@/lib/public-profile";
import { ReviewForm } from "./review-form";
import { CommunityReportButton } from "@/components/shared/community-report-button";

export async function NovelReviewSection({ novelId, novelSlug }: { novelId: number; novelSlug: string }) {
  const actor = await getCurrentProfile();
  const [summaryRows, rows, ownRows] = await Promise.all([
    db.select({ total: count(), average: avg(review.rating) }).from(review)
      .innerJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
      .where(and(eq(review.novelId, novelId), eq(review.isHidden, false), eq(review.ratingRemoved, false),
        eq(profileVisibility.profilePublic, true), eq(profileVisibility.reviewsPublic, true))),
    db.select({ id: review.id, profileId: review.profileId, rating: review.rating, ratingRemoved: review.ratingRemoved,
      content: review.content, createdAt: review.createdAt, updatedAt: review.updatedAt })
      .from(review).innerJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
      .where(and(eq(review.novelId, novelId), eq(review.isHidden, false),
        eq(profileVisibility.profilePublic, true), eq(profileVisibility.reviewsPublic, true)))
      .orderBy(desc(review.updatedAt)).limit(100),
    actor ? db.select({ rating: review.rating, content: review.content, isHidden: review.isHidden })
      .from(review).where(and(eq(review.novelId, novelId), eq(review.profileId, actor.id))).limit(1) : Promise.resolve([]),
  ]);
  const authors = await publicAuthors(rows.map(row => row.profileId));
  const total = summaryRows[0]?.total ?? 0;
  const average = Number(summaryRows[0]?.average ?? 0);
  const own = ownRows[0];
  return <section className="mt-8 space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-2">
      <div><h2 className="text-2xl font-bold">Reader reviews</h2>
        <p className="text-sm text-muted-foreground">{total ? `${average.toFixed(1)} / 5 from ${total} ${total === 1 ? "rating" : "ratings"}` : "No ratings yet"}</p>
      </div>
      <Link className="text-sm underline" href={`/novels/${novelSlug}`}>Novel page</Link>
    </header>
    {actor ? <Card className="space-y-3 p-4">
      <h3 className="font-semibold">{own ? "Edit your review" : "Rate this novel"}</h3>
      <ReviewForm novelId={novelId} rating={own?.rating ?? 5} content={own?.content ?? ""} />
      <p className="text-xs text-muted-foreground">Your rating and written review appear on this page only when “Show my reviews” is enabled in your profile privacy settings.</p>
      {own?.isHidden && <p className="text-sm text-muted-foreground">Your review is hidden while moderators review it. You can still edit it.</p>}
    </Card> : <p><Link className="underline" href={`/auth/sign-in?next=${encodeURIComponent(`/novels/${novelSlug}`)}`}>Sign in</Link> to rate this novel.</p>}
    {!rows.length ? <p className="text-sm text-muted-foreground">No written reviews yet.</p> : <div className="space-y-3">
      {rows.map(row => {
        const author = authors.get(row.profileId)!;
        return <Card key={row.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{author.profileUrl ? <Link className="underline" href={author.profileUrl}>{author.displayName}</Link> : author.displayName}
              <span className="ml-2 text-sm text-muted-foreground">{row.ratingRemoved ? "Rating removed" : `${row.rating} / 5`}</span></p>
            <time className="text-xs text-muted-foreground">{row.updatedAt.toLocaleDateString()}</time>
          </div>
          {row.content && <p className="whitespace-pre-wrap">{row.content}</p>}
          {actor && actor.id !== row.profileId && <CommunityReportButton target="REVIEW" targetId={row.id} />}
        </Card>;
      })}
    </div>}
  </section>;
}
