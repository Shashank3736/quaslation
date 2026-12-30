import { ContinueReading } from "@/components/reader/library";
import { SaveBook } from "@/components/reader/save-book";
import { cn, shortifyString } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getNovelList, getNovelChapters } from "@/lib/db/query";
import ChapterList from "./_components/chapter-list";
import { Metadata } from "next";
import { CACHE_SCOPE } from "@/lib/cache";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/server";
import { archivedComment, novelFavorite, novelFollow } from "@/lib/db/schema";
import { count, eq, and, asc, sql } from "drizzle-orm";
import { FollowNovelButton } from "@/components/shared/follow-novel-button";
import { FavoriteNovelButton } from "@/components/shared/favorite-novel-button";
import { NovelReviewSection, novelReviewSummary } from "@/components/shared/reviews/novel-review-section";
import { NovelVisitTracker } from "@/components/shared/recommended-novels";
import { NovelCover } from "@/components/shared/novel-cover";

export const revalidate = 86400; // 24 hours
export const dynamicParams = true;

export async function generateStaticParams() {
  const novels = await getNovelList();

  return novels.map((novel) => ({
    slug: novel.slug,
  }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const paramsResolved = await params;
  const getNovelMetadata = unstable_cache(async (slug) => {
    return await db.query.novel.findFirst({
      columns: {
        title: true,
      },
      where: (novel, { eq }) => eq(novel.slug, slug),
      with: {
        richText: {
          columns: {
            text: true,
          }
        }
      }
    })
  },
    [CACHE_SCOPE, paramsResolved.slug],
    {
      revalidate: 24 * 3600,
      tags: [`novel:update:${paramsResolved.slug}`]
    }
  );
  const novel = await getNovelMetadata(paramsResolved.slug);
  if (!novel) return {
    title: "Not Found",
  }
  return {
    title: novel.title,
    description: shortifyString(novel.richText.text, 512)
  }
}

const getNovel = async (slug: string) => {
  return await db.query.novel.findFirst({
    columns: {
      id: true,
      title: true,
      thumbnail: true,
      originalTitle: true,
      alternateTitles: true,
      originalLanguage: true,
      workType: true,
      releaseYear: true,
      originalStatus: true,
      translationStatus: true,
      totalChapterCount: true,
    },
    where: (novel, { eq }) => eq(novel.slug, slug),
    with: {
      richText: {
        columns: {
          html: true,
        }
      },
      terms: { with: { term: { columns: { kind: true, label: true } } } },
      credits: { columns: { name: true, role: true }, orderBy: (credit, { asc }) => asc(credit.sortOrder) },
      sources: { columns: { label: true, url: true }, orderBy: (source, { asc }) => asc(source.sortOrder) },
      staffPick: { columns: { note: true, displayOrder: true } },
    }
  });
}

const archivePageSize = 50;

function statusLabel(status: string) {
  return status === "UNKNOWN"
    ? "Status unknown"
    : status.charAt(0) + status.slice(1).toLowerCase();
}

function formatUtcDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export default async function NovelPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ archive?: string | string[] }>;
}) {
  const { archive } = await searchParams;
  const archivePage = Number(archive ?? 1);
  if (Array.isArray(archive) || !Number.isSafeInteger(archivePage) || archivePage < 1 ||
    archivePage > Math.ceil(2147483647 / archivePageSize)) notFound();
  const paramsResolved = await params;
  const getNovelCache = unstable_cache(getNovel, [CACHE_SCOPE, paramsResolved.slug], {
    tags: [`novel:update:${paramsResolved.slug}`],
    revalidate: 12 * 3600
  });

  const novel = await getNovelCache(paramsResolved.slug);

  if (!novel) notFound();

  const actor = await getCurrentProfile();
  const [chapters, followerRows, followingRows, favoriteRows, history, reviewSummary] = await Promise.all([
    getNovelChapters(novel.id),
    db.select({ total: count() }).from(novelFollow).where(eq(novelFollow.novelId, novel.id)),
    actor ? db.select({ novelId: novelFollow.novelId }).from(novelFollow).where(and(
      eq(novelFollow.novelId, novel.id), eq(novelFollow.profileId, actor.id),
    )).limit(1) : Promise.resolve([]),
    actor ? db.select({ novelId: novelFavorite.novelId }).from(novelFavorite).where(and(
      eq(novelFavorite.novelId, novel.id), eq(novelFavorite.profileId, actor.id),
    )).limit(1) : Promise.resolve([]),
    db.select({ id: archivedComment.id, total: sql<number>`count(*) over ()`.mapWith(Number),
      authorNumber: archivedComment.authorNumber, content: archivedComment.content,
      createdAt: archivedComment.createdAt, isEdited: archivedComment.isEdited })
      .from(archivedComment).where(and(eq(archivedComment.novelId, novel.id), eq(archivedComment.isHidden, false)))
      .orderBy(asc(archivedComment.createdAt), asc(archivedComment.id)).limit(archivePageSize).offset((archivePage - 1) * archivePageSize),
    novelReviewSummary(novel.id),
  ]);
  const archiveCount = history[0]?.total ?? 0;
  if (archivePage > 1 && !archiveCount) notFound();
  const followerCount = followerRows[0]?.total ?? 0;
  const following = followingRows.length > 0;
  const favorite = favoriteRows.length > 0;
  const publicChapterCount = chapters.filter(chapter => !chapter.premium).length;
  const firstChapter = chapters.at(0);
  const latestChapter = chapters.at(-1);
  const nextUnlockAt = chapters.filter(chapter => chapter.premium)
    .map(chapter => chapter.publicAt).filter((date): date is Date => date !== null)
    .map(date => new Date(date)).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const genres = novel.terms.filter(({ term }) => term.kind === "GENRE").map(({ term }) => term.label);
  const tags = novel.terms.filter(({ term }) => term.kind === "TAG").map(({ term }) => term.label);
  const warnings = novel.terms.filter(({ term }) => term.kind === "WARNING").map(({ term }) => term.label);
  const latestChapterLabel = latestChapter
    ? `${latestChapter.volume.number >= 0 ? `Vol. ${latestChapter.volume.number} · ` : ""}Ch. ${latestChapter.number}`
    : "No chapters yet";
  const publicProgressLabel = novel.totalChapterCount === null
    ? `${publicChapterCount} public · total unknown`
    : novel.totalChapterCount === 0
      ? `${publicChapterCount} public · known total 0`
      : `${publicChapterCount} / ${novel.totalChapterCount} chapters (${Math.min(100, Math.round((publicChapterCount / novel.totalChapterCount) * 100))}%)`;
  const originalWorkLabel = [
    novel.originalStatus === "UNKNOWN" ? null : statusLabel(novel.originalStatus),
    novel.releaseYear,
    novel.originalLanguage,
    novel.workType,
  ].filter(Boolean).join(" · ") || "Details not provided";
  const fallbackChapter = firstChapter ? {
    href: `/novels/${paramsResolved.slug}/${firstChapter.slug}`,
    label: !actor && firstChapter.premium ? "Preview chapter" : "Read now",
  } : undefined;
  const signInHref = `/auth/sign-in?next=${encodeURIComponent(`/novels/${paramsResolved.slug}`)}`;

  return (
    <div className="flex-1 bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <NovelVisitTracker novelId={novel.id} guest={!actor} />

      <section aria-labelledby="novel-heading" className="border-b border-[#E7E0D6] dark:border-[#272531]">
        <div className="mx-auto w-full max-w-[1024px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#746D7D] dark:text-[#A8A3B5]">
            <Link href="/novels" className="rounded-[2px] underline-offset-4 transition-colors hover:text-[#3F52CE] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">
              Novels
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="max-w-full truncate text-[#1D1A24] dark:text-[#F3EFE7]">
              {novel.title}
            </span>
          </nav>

          <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="mx-auto w-full max-w-[220px] sm:max-w-[260px] lg:col-span-4 lg:mx-0 lg:max-w-[300px]">
              <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[5px] border border-[#E3DCD2] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E]">
                <NovelCover
                  src={novel.thumbnail}
                  fallback="brand"
                  alt={`Cover art for ${novel.title}`}
                  sizes="(max-width: 640px) 220px, (max-width: 1024px) 260px, 300px"
                  className="object-cover"
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {novel.staffPick && (
                    <span className="inline-flex items-center rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
                      Staff pick
                    </span>
                  )}
                  <span className="inline-flex items-center rounded-full border border-[#E4DDD3] bg-white px-2.5 py-1 text-[11px] font-medium leading-none tabular-nums text-[#655F6D] dark:border-[#3A3845] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
                    {publicChapterCount} public {publicChapterCount === 1 ? "chapter" : "chapters"}
                  </span>
                  {chapters.some(chapter => chapter.premium) && (
                    <span className="inline-flex items-center rounded-full bg-[#EAF2FF] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#2E4BA8] dark:bg-[#19243F] dark:text-[#B6CCFF]">
                      Early access
                    </span>
                  )}
                </div>

                <h1
                  id="novel-heading"
                  className="text-balance font-[family-name:var(--font-newsreader)] text-[2.35rem] font-medium leading-[1.06] tracking-[-0.035em] sm:text-[3rem] lg:text-[3.25rem]"
                >
                  {novel.title}
                </h1>

                {(novel.originalTitle || novel.alternateTitles.length > 0) && (
                  <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                    {novel.originalTitle && <>Original title: {novel.originalTitle}</>}
                    {novel.originalTitle && novel.alternateTitles.length > 0 && " · "}
                    {novel.alternateTitles.length > 0 && <>Also known as: {novel.alternateTitles.join(" · ")}</>}
                  </p>
                )}

                {(novel.credits.length > 0 || reviewSummary.total > 0) && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-sm text-[#655F6D] dark:text-[#AAA5B7]">
                    {novel.credits.map(credit => (
                      <span key={`${credit.role}:${credit.name}`}>
                        {credit.role}: <strong className="font-semibold text-[#1D1A24] dark:text-[#F3EFE7]">{credit.name}</strong>
                      </span>
                    ))}
                    {reviewSummary.total > 0 && (
                      <span className="tabular-nums" aria-label={`Rated ${reviewSummary.average.toFixed(1)} out of 5 from ${reviewSummary.total} public ${reviewSummary.total === 1 ? "rating" : "ratings"}`}>
                        ★ {reviewSummary.average.toFixed(1)}{" "}
                        <span className="text-[#746D7D] dark:text-[#A8A3B5]">
                          ({reviewSummary.total} public {reviewSummary.total === 1 ? "rating" : "ratings"})
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {firstChapter && (
                    <ContinueReading
                      key={actor?.id ?? "guest"}
                      owner={actor?.id ?? null}
                      novelId={novel.id}
                      fallbackChapter={fallbackChapter}
                    />
                  )}
                  {actor ? (
                    <>
                      <FollowNovelButton
                        novelId={novel.id}
                        slug={paramsResolved.slug}
                        following={following}
                        label={novel.title}
                      />
                      <FavoriteNovelButton
                        novelId={novel.id}
                        slug={paramsResolved.slug}
                        favorite={favorite}
                      />
                      <SaveBook owner={actor.id} novelId={novel.id} />
                    </>
                  ) : (
                    <Button variant="editorialOutline" asChild>
                      <Link href={signInHref}>Sign in to follow</Link>
                    </Button>
                  )}
                </div>
                <p className="text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">
                  {followerCount.toLocaleString()} {followerCount === 1 ? "reader follows" : "readers follow"}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[#E7E0D6] py-5 dark:border-[#272531] sm:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#746D7D] dark:text-[#A8A3B5]">Latest chapter</dt>
                  <dd className="text-sm font-semibold leading-5 tabular-nums text-[#1D1A24] dark:text-[#F3EFE7]">{latestChapterLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#746D7D] dark:text-[#A8A3B5]">Translation</dt>
                  <dd className="text-sm font-semibold leading-5 text-[#1D1A24] dark:text-[#F3EFE7]">{statusLabel(novel.translationStatus)}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#746D7D] dark:text-[#A8A3B5]">Public progress</dt>
                  <dd className="text-sm font-semibold leading-5 tabular-nums text-[#1D1A24] dark:text-[#F3EFE7]">{publicProgressLabel}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#746D7D] dark:text-[#A8A3B5]">Original work</dt>
                  <dd className="text-sm font-semibold leading-5 text-[#1D1A24] dark:text-[#F3EFE7]">{originalWorkLabel}</dd>
                </div>
              </dl>

              {(genres.length > 0 || tags.length > 0 || warnings.length > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {genres.map(label => (
                    <span key={`genre:${label}`} className="inline-flex items-center rounded-full border border-[#E4DDD3] bg-[#F5F1EB] px-2.5 py-1 text-[11px] font-medium leading-none text-[#3F3A47] dark:border-[#3A3845] dark:bg-[#24232E] dark:text-[#D6D1DF]">
                      {label}
                    </span>
                  ))}
                  {tags.map(label => (
                    <span key={`tag:${label}`} className="inline-flex items-center rounded-full border border-[#E4DDD3] px-2.5 py-1 text-[11px] font-medium leading-none text-[#655F6D] dark:border-[#3A3845] dark:text-[#AAA5B7]">
                      {label}
                    </span>
                  ))}
                  {warnings.map(label => (
                    <span key={`warning:${label}`} className="inline-flex items-center rounded-full bg-[#FFF4E5] px-2.5 py-1 text-[11px] font-medium leading-none text-[#8A5A17] dark:bg-[#30261A] dark:text-[#F3C77B]">
                      Content note: {label}
                    </span>
                  ))}
                </div>
              )}

              {novel.sources.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#746D7D] dark:text-[#A8A3B5]">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em]">Sources</span>
                  {novel.sources.map(source => (
                    <a
                      key={source.url}
                      className="rounded-[2px] underline underline-offset-4 transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]"
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.label}<span className="sr-only"> (opens in new tab)</span>
                    </a>
                  ))}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="synopsis-heading" className="border-b border-[#E7E0D6] bg-[#F5F1EB] dark:border-[#272531] dark:bg-[#17161D]">
        <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 gap-6 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:gap-10 lg:px-8">
          <div className="flex flex-col gap-2 lg:col-span-4">
            <h2 id="synopsis-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
              Synopsis
            </h2>
            {nextUnlockAt && (
              <p className="text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">
                Next public unlock: <time dateTime={nextUnlockAt.toISOString()}>{formatUtcDate(nextUnlockAt)}</time>
              </p>
            )}
          </div>
          <div className="max-w-prose lg:col-span-8">
            <div
              className={cn(
                "prose max-w-none text-[#3F3A47] dark:prose-invert dark:text-[#D6D1DF]",
                "prose-headings:font-[family-name:var(--font-newsreader)] prose-headings:font-semibold prose-headings:text-[#1D1A24] dark:prose-headings:text-[#F3EFE7]",
                "prose-p:text-[#3F3A47] prose-li:text-[#3F3A47] dark:prose-p:text-[#D6D1DF] dark:prose-li:text-[#D6D1DF]",
                "prose-a:text-[#3F52CE] dark:prose-a:text-[#9FB0FF] prose-strong:text-[#1D1A24] dark:prose-strong:text-[#F3EFE7]"
              )}
              dangerouslySetInnerHTML={{ __html: novel.richText.html }}
            />
          </div>
        </div>
      </section>

      {archiveCount > 0 && (
        <section aria-label="Archived discussion" className="border-b border-[#E7E0D6] dark:border-[#272531]">
          <div className="mx-auto w-full max-w-[1024px] px-4 py-8 sm:px-6 lg:px-8">
            <details id="archive" open={archive !== undefined} className="scroll-mt-24 rounded-[5px] border border-[#E4DDD3] bg-white dark:border-[#302E3A] dark:bg-[#1B1A22]">
              <summary className="cursor-pointer p-5 font-[family-name:var(--font-newsreader)] text-lg font-semibold marker:text-[#3F52CE]">
                Archived discussion · {archiveCount} {archiveCount === 1 ? "comment" : "comments"} · may contain spoilers
              </summary>
              <div className="border-t border-[#EEE8DF] p-5 dark:border-[#2C2A35]">
                <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                  These comments were preserved from the previous site. They are read-only and do not link to former accounts.
                </p>
                <div className="mt-4 space-y-4">
                  {history.map(item => (
                    <article key={item.id} className="border-t border-[#EEE8DF] pt-4 first:border-t-0 first:pt-0 dark:border-[#2C2A35]">
                      <p className="text-[11px] font-medium text-[#746D7D] dark:text-[#A8A3B5]">
                        Archived reader {item.authorNumber} · <time dateTime={new Date(item.createdAt).toISOString()}>{formatUtcDate(new Date(item.createdAt))}</time>{item.isEdited ? " · edited" : ""}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-[#3F3A47] dark:text-[#D6D1DF]">{item.content}</p>
                    </article>
                  ))}
                </div>
                {archiveCount > archivePageSize && (
                  <nav aria-label="Archived discussion pages" className="mt-5 flex flex-wrap items-center gap-4 border-t border-[#EEE8DF] pt-4 text-sm dark:border-[#2C2A35]">
                    {archivePage > 1 && <Link className="underline underline-offset-4" href={`?archive=${archivePage - 1}#archive`}>Previous comments</Link>}
                    <span className="text-xs text-[#746D7D] dark:text-[#A8A3B5]">Page {archivePage} of {Math.ceil(archiveCount / archivePageSize)}</span>
                    {archivePage * archivePageSize < archiveCount && <Link className="underline underline-offset-4" href={`?archive=${archivePage + 1}#archive`}>Next comments</Link>}
                  </nav>
                )}
              </div>
            </details>
          </div>
        </section>
      )}

      <section aria-labelledby="chapters-heading" className="border-b border-[#E7E0D6] dark:border-[#272531]">
        <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <ChapterList novelSlug={paramsResolved.slug} data={chapters} />
        </div>
      </section>

      <NovelReviewSection novelId={novel.id} novelSlug={paramsResolved.slug} summary={reviewSummary} />
    </div>
  );
}
