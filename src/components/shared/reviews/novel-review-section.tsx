import Link from "next/link";
import { and, avg, count, desc, eq } from "drizzle-orm";
import { getCurrentProfile } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { profileVisibility, review } from "@/lib/db/schema";
import { publicAuthors } from "@/lib/public-profile";
import { ReviewForm } from "./review-form";
import { CommunityReportButton } from "@/components/shared/community-report-button";

export type ReviewSummary = { total: number; average: number };

export async function novelReviewSummary(novelId: number): Promise<ReviewSummary> {
  const [row] = await db.select({ total: count(), average: avg(review.rating) }).from(review)
    .innerJoin(profileVisibility, eq(profileVisibility.profileId, review.profileId))
    .where(and(eq(review.novelId, novelId), eq(review.isHidden, false), eq(review.ratingRemoved, false),
      eq(profileVisibility.profilePublic, true), eq(profileVisibility.reviewsPublic, true)));
  return { total: row?.total ?? 0, average: Number(row?.average ?? 0) };
}

export async function NovelReviewSection({ novelId, novelSlug, summary }: {
  novelId: number;
  novelSlug: string;
  summary?: ReviewSummary;
}) {
  const actor = await getCurrentProfile();
  const [resolvedSummary, rows, ownRows] = await Promise.all([
    summary ? Promise.resolve(summary) : novelReviewSummary(novelId),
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
  const { total, average } = resolvedSummary;
  const own = ownRows[0];
  const signInHref = `/auth/sign-in?next=${encodeURIComponent(`/novels/${novelSlug}`)}`;

  return <section aria-labelledby="reviews-heading">
    <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="reviews-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
            Reader reviews
          </h2>
          <p className="mt-2 text-sm leading-6 tabular-nums text-[#655F6D] dark:text-[#AAA5B7]">
            {total ? `★ ${average.toFixed(1)} average across ${total} public ${total === 1 ? "rating" : "ratings"}` : "No ratings yet"}
          </p>
        </div>
        {!actor && <Link href={signInHref} className="inline-flex shrink-0 items-center self-start rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF] sm:self-auto">
          Write a review
        </Link>}
      </header>

      {actor && <div className="mt-6 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-6">
        <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">
          {own ? "Edit your review" : "Rate this novel"}
        </h3>
        <div className="mt-4">
          <ReviewForm novelId={novelId} rating={own?.rating ?? 5} content={own?.content ?? ""} />
        </div>
        <p className="mt-4 text-xs leading-5 text-[#746D7D] dark:text-[#A8A3B5]">
          Your rating and written review appear on this page only when “Show my reviews” is enabled in your profile privacy settings.
        </p>
        {own?.isHidden && <p className="mt-2 text-xs leading-5 text-[#8A5A17] dark:text-[#F3C77B]">
          Your review is hidden while moderators review it. You can still edit it.
        </p>}
      </div>}

      {!rows.length ? <div className="mt-6 rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-6 text-sm text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
        No written reviews yet.
      </div> : <div className="mt-6 grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
        {rows.map(row => {
          const author = authors.get(row.profileId)!;
          return <article key={row.id} className="flex h-full flex-col gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22]">
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">
                  {author.profileUrl ? <Link className="rounded-[2px] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:focus-visible:outline-[#93A5FF]" href={author.profileUrl}>{author.displayName}</Link> : author.displayName}
                </p>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-[#8F4A22] dark:text-[#FFC5A3]" aria-label={row.ratingRemoved ? "Rating removed" : `${row.rating} out of 5`}>
                  {row.ratingRemoved ? "Rating removed" : `★ ${row.rating} / 5`}
                </span>
              </div>
              {row.content && <p className="whitespace-pre-wrap text-pretty break-words text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{row.content}</p>}
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE8DF] pt-3 text-[11px] font-medium text-[#746D7D] dark:border-[#2C2A35] dark:text-[#A8A3B5]">
              <time dateTime={row.updatedAt.toISOString()}>
                {row.updatedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </time>
              {actor && actor.id !== row.profileId && <CommunityReportButton target="REVIEW" targetId={row.id} />}
            </div>
          </article>;
        })}
      </div>}
    </div>
  </section>;
}
