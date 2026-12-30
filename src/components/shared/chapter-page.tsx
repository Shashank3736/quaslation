import React from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { Reader } from '../reader/reader'
import { passages } from '@/lib/passages'
import { getSignInUrl } from '@/lib/auth/redirect'
import { Button } from '../ui/button'
import { ChapterNavigation } from './chapter-navigation'
import { getChapterBySlug } from '@/lib/db/query'
import JoinDiscord from './join-discord'
import NovelSuggestions from './novel-suggestions'

function formatPublicDate(value: Date | string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value))
}

export const ChapterPage = async ({
  chapter,
  novelSlug,
  owner,
  commentSection
}: {
  chapter: Awaited<ReturnType<typeof getChapterBySlug>>,
  novelSlug: string,
  owner: string | null,
  commentSection?: React.ReactNode
}) => {
  const previous = chapter.previous
  const next = chapter.next
  const previousHref = previous ? `/novels/${novelSlug}/${previous.slug}` : undefined
  const nextHref = next ? `/novels/${novelSlug}/${next.slug}` : undefined
  const previousLabel = previous?.number != null ? `Previous · Ch. ${previous.number}` : 'Previous'
  const nextLabel = next?.number != null ? `Next · Ch. ${next.number}` : 'Next'
  const volumeLabel = chapter.volumeNumber >= 0 ? `Volume ${chapter.volumeNumber}` : ''

  return (
    <div className="flex w-full flex-1 flex-col bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      {chapter.content === null ? (
        <article aria-labelledby="chapter-title" className="border-b border-[#E7E0D6] bg-[#FBF8F3] dark:border-[#272531] dark:bg-[#111015]">
          <div className="mx-auto w-full max-w-[720px] px-4 py-12 sm:px-6 sm:py-16">
            <header className="flex flex-col gap-3 border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">
                <span className="tabular-nums">
                  {volumeLabel ? `${volumeLabel} · ` : ''}Chapter {chapter.number}
                </span>
                {chapter.publicAt && (
                  <time dateTime={new Date(chapter.publicAt).toISOString()} className="font-medium normal-case tracking-normal text-[#746D7D] dark:text-[#A8A3B5]">
                    Public unlock {formatPublicDate(chapter.publicAt)}
                  </time>
                )}
              </div>
              <h1 id="chapter-title" className="text-balance font-[family-name:var(--font-newsreader)] text-[2.15rem] font-medium leading-[1.1] tracking-[-0.03em] text-[#1D1A24] dark:text-[#F3EFE7] sm:text-[2.75rem]">
                {chapter.title}
              </h1>
            </header>

            <div className="mt-8 flex flex-col gap-6">
              <p className="whitespace-pre-wrap text-pretty font-[family-name:var(--font-newsreader)] text-lg leading-8 text-[#1D1A24] dark:text-[#F3EFE7]">
                {chapter.textContent}…
              </p>

              <section aria-labelledby="early-access-heading" className="rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-6">
                <span className="inline-flex items-center rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[11px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
                  Early access
                </span>
                <h2 id="early-access-heading" className="mt-3 font-[family-name:var(--font-newsreader)] text-2xl font-medium leading-tight tracking-[-0.02em]">
                  Early access
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
                  Sign in for free to read now.
                  {chapter.publicAt && (
                    <> Public access starts <time dateTime={new Date(chapter.publicAt).toISOString()} className="tabular-nums">{formatPublicDate(chapter.publicAt)}</time>.</>
                  )}
                </p>
                <Button variant="editorial" asChild className="mt-5 gap-2">
                  <Link href={getSignInUrl(`/novels/${novelSlug}/${chapter.slug}`)}>
                    Sign in to read
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </section>
            </div>
          </div>
        </article>
      ) : (
        <Reader
          key={`${owner ?? "guest"}-${chapter.revisionId}`}
          owner={owner}
          chapterTitle={chapter.title}
          volumeNumber={chapter.volumeNumber}
          publishedAt={chapter.publicAt}
          book={{ novelId: chapter.novelId, title: chapter.novelTitle, slug: novelSlug, thumbnail: chapter.novelThumbnail, chapterId: chapter.id,
            revisionId: chapter.revisionId, chapterSlug: chapter.slug, serial: chapter.serial, number: chapter.number }}
        >
          <div dangerouslySetInnerHTML={{ __html: passages(chapter.content).html() }} />
        </Reader>
      )}

      <nav aria-label="Chapter navigation" className="border-b border-[#E7E0D6] bg-[#FBF8F3] dark:border-[#272531] dark:bg-[#111015]">
        <div className="mx-auto flex w-full max-w-[752px] flex-wrap items-center justify-between gap-3 px-4 py-8 sm:px-6">
          {previousHref ? (
            <Button variant="editorialOutline" asChild className="gap-2">
              <Link href={previousHref} title={previous?.title ?? undefined} aria-label={`Go to previous chapter: ${previousLabel}${previous?.title ? `, ${previous.title}` : ""}`}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                {previousLabel}
              </Link>
            </Button>
          ) : (
            <Button variant="editorialOutline" disabled aria-disabled="true" aria-label="No previous chapter available" className="gap-2">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Previous
            </Button>
          )}

          <Button variant="editorialOutline" asChild>
            <Link href={`/novels/${novelSlug}`}>All chapters</Link>
          </Button>

          {nextHref ? (
            <Button variant="editorial" asChild className="gap-2">
              <Link href={nextHref} title={next?.title ?? undefined} aria-label={`Go to next chapter: ${nextLabel}${next?.title ? `, ${next.title}` : ""}`}>
                {nextLabel}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button variant="editorial" disabled aria-disabled="true" aria-label="No next chapter available" className="gap-2">
              Next
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </nav>

      <ChapterNavigation previousLink={previousHref} nextLink={nextHref} />

      <section aria-labelledby="suggestions-heading" className="border-b border-[#E7E0D6] bg-[#F5F1EB] dark:border-[#272531] dark:bg-[#17161D]">
        <div className="mx-auto grid w-full max-w-[1024px] grid-cols-1 items-start gap-8 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:gap-8 lg:px-8">
          <div className="min-w-0 lg:col-span-8">
            <NovelSuggestions currentNovelId={chapter.novelId} />
          </div>
          <div className="min-w-0 lg:col-span-4">
            <JoinDiscord variant="editorial" />
          </div>
        </div>
      </section>

      {commentSection}
    </div>
  )
}
