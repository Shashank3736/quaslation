import React from 'react'
import { Reader } from '../reader/reader'
import { passages } from '@/lib/passages'
import { getSignInUrl } from '@/lib/auth/redirect'
import { Button } from '../ui/button'
import Link from 'next/link'
import { ChapterNavigation } from './chapter-navigation'
import { getChapterBySlug } from '@/lib/db/query'
import JoinDiscord from './join-discord'
import NovelSuggestions from './novel-suggestions'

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
  return (
    <div className="py-4 space-y-6">
      {chapter.content === null ? (
        <div className="mx-auto max-w-3xl space-y-6 rounded-xl border bg-card p-6">
          <h1 className="text-3xl font-semibold">Chapter {chapter.number} · {chapter.title}</h1>
          <div className="space-y-5">
            <p className="whitespace-pre-wrap leading-relaxed">{chapter.textContent}…</p>
            <section className="space-y-3 rounded-lg border bg-card p-5">
              <h2 className="text-xl font-bold">Early access</h2>
              <p>Sign in for free to read now. Public access starts {chapter.publicAt?.toUTCString()}.</p>
              <Button asChild><Link href={getSignInUrl(`/novels/${novelSlug}/${chapter.slug}`)}>Sign in to read</Link></Button>
            </section>
          </div>
        </div>
      ) : (
        <Reader key={`${owner ?? "guest"}-${chapter.revisionId}`} owner={owner} chapterTitle={chapter.title}
          book={{ novelId: chapter.novelId, title: chapter.novelTitle, slug: novelSlug, chapterId: chapter.id,
            revisionId: chapter.revisionId, chapterSlug: chapter.slug, serial: chapter.serial, number: chapter.number }}>
          <div dangerouslySetInnerHTML={{ __html: passages(chapter.content).html() }} />
        </Reader>
      )}

      <nav aria-label="Chapter navigation" className='max-w-4xl mx-auto flex flex-wrap gap-3 justify-center items-center'>
        {previous ? (
          <Button asChild aria-label="Go to previous chapter" className='bg-brutal-yellow hover:bg-brutal-yellow text-black border-brutal border-black dark:border-white shadow-brutal hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all'>
            <Link href={`/novels/${novelSlug}/${previous.slug}`}>← Previous</Link>
          </Button>
        ):(
          <Button disabled aria-disabled="true" aria-label="No previous chapter available" className='border-brutal border-black dark:border-white shadow-brutal opacity-50'>
            ← Previous
          </Button>
        )}
        <Button asChild variant={"secondary"} aria-label="View all chapters" className='bg-brutal-cyan hover:bg-brutal-cyan text-black border-brutal border-black dark:border-white shadow-brutal hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all font-semibold'>
          <Link href={`/novels/${novelSlug}`}>All Chapters</Link>
        </Button>
        {next ? (
          <Button asChild aria-label="Go to next chapter" className='bg-brutal-yellow hover:bg-brutal-yellow text-black border-brutal border-black dark:border-white shadow-brutal hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all'>
            <Link href={`/novels/${novelSlug}/${next.slug}`}>Next →</Link>
          </Button>
        ):(
          <Button disabled aria-disabled="true" aria-label="No next chapter available" className='border-brutal border-black dark:border-white shadow-brutal opacity-50'>
            Next →
          </Button>
        )}
        <ChapterNavigation previousLink={previous ? `/novels/${novelSlug}/${previous.slug}` : undefined} nextLink={next ? `/novels/${novelSlug}/${next.slug}` : undefined} />
      </nav>

      <NovelSuggestions currentNovelId={chapter.novelId} />
      <JoinDiscord />
      {commentSection}
    </div>
  )
}
