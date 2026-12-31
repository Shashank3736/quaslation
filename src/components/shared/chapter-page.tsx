import React from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { Reader } from '../reader/reader'
import { Button } from '../ui/button'
import { ChapterNavigation } from './chapter-navigation'
import { getChapterBySlug } from '@/lib/db/query'
import { toReaderChapter } from '@/lib/reader-data'
import { readerChapterPath, readerNovelPath } from '@/lib/reader'
import JoinDiscord from './join-discord'
import NovelSuggestions from './novel-suggestions'
import { ChapterGate } from './chapter-gate'
import { CommentSection } from './comments/comment-section'

export const ChapterPage = async ({
  chapter,
  novelSlug,
  owner,
  currentUser,
}: {
  chapter: Awaited<ReturnType<typeof getChapterBySlug>>,
  novelSlug: string,
  owner: string | null,
  currentUser: { id: string } | null,
}) => {
  const readerChapter = toReaderChapter(chapter)
  const previous = readerChapter.previous
  const next = readerChapter.next
  const previousHref = previous ? readerChapterPath(novelSlug, previous.slug) : undefined
  const nextHref = next ? readerChapterPath(novelSlug, next.slug) : undefined
  const previousLabel = previous?.number != null ? `Previous · Ch. ${previous.number}` : 'Previous'
  const nextLabel = next?.number != null ? `Next · Ch. ${next.number}` : 'Next'
  const suggestions = (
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
  )

  if (readerChapter.html === null) {
    return (
      <div className="flex w-full flex-1 flex-col bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
        <ChapterGate chapter={readerChapter} novelSlug={novelSlug} />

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
              <Link href={readerNovelPath(novelSlug)}>All chapters</Link>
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
        {suggestions}
        <CommentSection
          novelId={chapter.novelId}
          novelSlug={novelSlug}
          chapterSlug={readerChapter.slug}
          currentUser={currentUser}
        />
      </div>
    )
  }

  return (
    <div className="flex w-full flex-1 flex-col bg-[#FBF8F3] font-[family-name:var(--font-manrope)] text-[#1D1A24] selection:bg-[#DCE7FF] selection:text-[#15245A] dark:bg-[#111015] dark:text-[#F3EFE7] dark:selection:bg-[#2B3A66] dark:selection:text-[#EEF2FF]">
      <Reader
        key={`${owner ?? "guest"}-${chapter.revisionId}`}
        owner={owner}
        novel={{ id: chapter.novelId, title: chapter.novelTitle, slug: novelSlug, thumbnail: chapter.novelThumbnail }}
        initialChapter={readerChapter}
        currentUser={currentUser}
        endContent={suggestions}
      />
    </div>
  )
}
