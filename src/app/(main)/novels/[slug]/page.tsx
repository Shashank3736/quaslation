import { ContinueReading } from "@/components/reader/library";
import { SaveBook } from "@/components/reader/save-book";
import H2 from '@/components/typography/h2';
import { cn, shortifyString } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { getNovelList, getNovelChapters } from '@/lib/db/query';
import ChapterList from './_components/chapter-list';
import { Metadata } from 'next';
import { CACHE_SCOPE } from '@/lib/cache';
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { notFound } from 'next/navigation';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getCurrentProfile } from '@/lib/auth/server';
import { archivedComment, novelFavorite, novelFollow } from '@/lib/db/schema';
import { count, eq, and, asc, sql } from 'drizzle-orm';
import { FollowNovelButton } from '@/components/shared/follow-novel-button';
import { FavoriteNovelButton } from '@/components/shared/favorite-novel-button';
import { NovelReviewSection } from '@/components/shared/reviews/novel-review-section';
import { NovelVisitTracker } from '@/components/shared/recommended-novels';
import { NovelCover } from '@/components/shared/novel-cover';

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
    }
  });
}


const archivePageSize = 50;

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
  const [chapters, followerRows, followingRows, favoriteRows, history] = await Promise.all([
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
  ]);
  const archiveCount = history[0]?.total ?? 0;
  if (archivePage > 1 && !archiveCount) notFound();
  const followerCount = followerRows[0]?.total ?? 0;
  const following = followingRows.length > 0;
  const favorite = favoriteRows.length > 0;
  const publicChapterCount = chapters.filter(chapter => !chapter.premium).length;
  const nextUnlockAt = chapters.filter(chapter => chapter.premium)
    .map(chapter => chapter.publicAt).filter((date): date is Date => date !== null)
    .map(date => new Date(date)).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const genres = novel.terms.filter(({ term }) => term.kind === "GENRE").map(({ term }) => term.label);
  const tags = novel.terms.filter(({ term }) => term.kind === "TAG").map(({ term }) => term.label);
  const warnings = novel.terms.filter(({ term }) => term.kind === "WARNING").map(({ term }) => term.label);
  return (
    <div className='p-2 sm:p-4'>
      <NovelVisitTracker novelId={novel.id} guest={!actor} />
      {/* Hero Section with Cover and Info */}
      <div className='mb-8'>
        <div className='flex flex-col lg:flex-row items-center gap-8'>
          {/* Cover Image */}
          <div className='max-w-full shrink-0'>
            <div className='relative group'>
              <div className="relative aspect-[2/3] w-[min(16rem,65vw)] max-w-full overflow-hidden rounded-2xl shadow-lg lg:w-[320px]">
                <NovelCover src={novel.thumbnail} alt={`Cover art for ${novel.title}`} sizes="(max-width: 1024px) 256px, 320px" className="object-cover transition-transform duration-300 group-hover:scale-105" />
              </div>
              <div className="absolute inset-0 bg-linear-to-t from-black/20 to-transparent rounded-2xl"></div>
            </div>
          </div>

          {/* Info Panel */}
          <div className='min-w-0 max-w-full grow lg:max-w-2xl'>
            <Card className="glass">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <H2 className="text-3xl font-bold text-gradient-indigo-violet mb-2">
                      {novel.title}
                    </H2>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="bg-gradient-to-r-indigo-violet text-primary">
                        {publicChapterCount} public chapters
                      </Badge>
                      {chapters.some(c => c.premium) && (
                        <Badge variant="secondary">
                          Early access
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-3">
                    <ContinueReading key={actor?.id ?? "guest"} owner={actor?.id ?? null} novelId={novel.id} />
                    {chapters.at(0) && (
                      <Button size="lg" className="bg-gradient-to-r-indigo-violet text-primary px-8" asChild>
                        <Link href={`${paramsResolved.slug}/${chapters[0].slug}`}>
                          {!actor && chapters[0].premium ? "Preview chapter" : "Read Now"}
                        </Link>
                      </Button>
                    )}
                    {actor && <SaveBook owner={actor.id} novelId={novel.id} />}
                    {actor ? <FollowNovelButton novelId={novel.id} slug={paramsResolved.slug} following={following} label={novel.title} />
                      : <Button variant="outline" asChild><Link href={`/auth/sign-in?next=${encodeURIComponent(`/novels/${paramsResolved.slug}`)}`}>Sign in to follow</Link></Button>}
                    {actor && <FavoriteNovelButton novelId={novel.id} slug={paramsResolved.slug} favorite={favorite} />}
                    <p className="text-center text-sm text-muted-foreground">
                      {followerCount} {followerCount === 1 ? "reader follows" : "readers follow"}
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <div className="text-muted-foreground mb-1">Latest Chapter</div>
                    {chapters.length > 0 && (
                      <div className="font-medium">
                        Vol. {chapters[chapters.length - 1].volume.number} Chapter {chapters[chapters.length - 1].number}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">Status</div>
                    <div className="font-medium">{novel.translationStatus === "UNKNOWN" ? "Translation status unknown" : novel.translationStatus.toLowerCase()}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">Public progress</div>
                    <div className="font-medium">{novel.totalChapterCount === null
                      ? `${publicChapterCount} released · total unknown`
                      : novel.totalChapterCount === 0
                        ? `${publicChapterCount} released · known total 0`
                        : `${publicChapterCount} / ${novel.totalChapterCount} chapters`}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">Original work</div>
                    <div className="font-medium">{[novel.originalStatus === "UNKNOWN" ? null : novel.originalStatus.toLowerCase(), novel.releaseYear, novel.originalLanguage, novel.workType].filter(Boolean).join(" · ") || "Details not provided"}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
            {nextUnlockAt && <p className="mt-3 text-sm text-muted-foreground">Next public unlock: <time dateTime={nextUnlockAt.toISOString()}>{nextUnlockAt.toUTCString()}</time></p>}
            {novel.originalTitle && <p className="mt-2 text-sm text-muted-foreground">Original title: {novel.originalTitle}</p>}
            {novel.alternateTitles.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Also known as: {novel.alternateTitles.join(" · ")}</p>}
            {novel.credits.length > 0 && <p className="mt-2 text-sm">{novel.credits.map(credit => <span key={`${credit.role}:${credit.name}`} className="mr-4"><span className="text-muted-foreground">{credit.role}:</span> {credit.name}</span>)}</p>}
            {novel.sources.length > 0 && <p className="mt-2 flex flex-wrap gap-3 text-sm">{novel.sources.map(source => <a key={source.url} className="underline" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>)}</p>}
            {(genres.length > 0 || tags.length > 0 || warnings.length > 0) && <div className="mt-3 flex flex-wrap gap-2">
              {genres.map(label => <Badge key={`genre:${label}`} variant="secondary">{label}</Badge>)}
              {tags.map(label => <Badge key={`tag:${label}`} variant="outline">{label}</Badge>)}
              {warnings.map(label => <Badge key={`warning:${label}`} className="bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-50">Warning: {label}</Badge>)}
            </div>}
          </div>
        </div>
      </div>

      {archiveCount > 0 && <details id="archive" open={archive !== undefined} className="mb-8 scroll-mt-24 rounded-xl border bg-card p-5">
        <summary className="cursor-pointer font-semibold">Archived discussion · {archiveCount} {archiveCount === 1 ? "comment" : "comments"} · may contain spoilers</summary>
        <p className="my-3 text-sm text-muted-foreground">These comments were preserved from the previous site. They are read-only and do not link to former accounts.</p>
        <div className="space-y-3">
          {history.map(item => <article key={item.id} className="border-t pt-3">
            <p className="text-xs text-muted-foreground">Archived reader {item.authorNumber} · {new Date(item.createdAt).toLocaleDateString()}{item.isEdited ? " · edited" : ""}</p>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{item.content}</p>
          </article>)}
        </div>
        {archiveCount > archivePageSize && <nav aria-label="Archived discussion pages" className="mt-5 flex flex-wrap gap-4 text-sm">
          {archivePage > 1 && <Link className="underline" href={`?archive=${archivePage - 1}#archive`}>Previous comments</Link>}
          <span>Page {archivePage} of {Math.ceil(archiveCount / archivePageSize)}</span>
          {archivePage * archivePageSize < archiveCount && <Link className="underline" href={`?archive=${archivePage + 1}#archive`}>Next comments</Link>}
        </nav>}
      </details>}

      {/* Novel Description */}
      <div className="mb-8">
        <Card className="glass">
          <CardContent className="p-6">
            <div
              className={cn("prose prose-lg dark:prose-invert max-w-none", "prose-headings:text-gradient-indigo-violet prose-h1:text-3xl prose-h2:text-2xl prose-h3:text-xl")}
              dangerouslySetInnerHTML={{ __html: novel.richText.html }}
            />
          </CardContent>
        </Card>
      </div>

      {/* Chapters Section */}
      <div className='mt-8'>
        <div className="flex flex-wrap items-center justify-between mb-6">
          <H2 className="text-2xl font-bold text-gradient-indigo-violet">Chapters</H2>
          <div className="text-sm text-muted-foreground">
            {chapters.length} total chapters
          </div>
        </div>
        <ChapterList novelSlug={paramsResolved.slug} data={chapters} />
      </div>
      <NovelReviewSection novelId={novel.id} novelSlug={paramsResolved.slug} />
    </div>
  )
}
