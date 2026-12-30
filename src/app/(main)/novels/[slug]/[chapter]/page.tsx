import { ChapterPage } from '@/components/shared/chapter-page';
import { getChapterBySlug, getChapterSlugMany } from '@/lib/db/query';
import { shortifyString } from '@/lib/utils';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import React from 'react';
import { CommentSection } from '@/components/shared/comments/comment-section';
import { getCurrentProfile } from '@/lib/auth/server';

export const revalidate = 86400; // 24 hours

export async function generateStaticParams() {
  return await getChapterSlugMany();
}


export async function generateMetadata({ params }:{ params: Promise<{ slug: string; chapter: string }>}): Promise<Metadata> {
  const paramsResolved = await params;
  const chapter = await getChapterBySlug(paramsResolved.chapter, paramsResolved.slug);
  if (!chapter) notFound();
  return {
    title: `${chapter.volumeNumber < 0 ? "":`Vol. ${chapter.volumeNumber} `}Chapter ${chapter.number} - ${chapter.novelTitle}`,
    description: chapter.title+"\n"+shortifyString(chapter.textContent, 400)
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string, chapter: string }>}) {
  const paramsResolved = await params;
  const currentProfile = await getCurrentProfile();
  const chapter = await getChapterBySlug(paramsResolved.chapter, paramsResolved.slug, !!currentProfile);
  if (!chapter) notFound();
  return (
    <ChapterPage 
      chapter={chapter}
      owner={currentProfile?.id ?? null}
      novelSlug={paramsResolved.slug}
      commentSection={chapter.content !== null &&
        <CommentSection
          novelId={chapter.novelId}
          novelSlug={paramsResolved.slug}
          chapterSlug={paramsResolved.chapter}
          currentUser={currentProfile ? { id: currentProfile.id } : null}
        />
      }
    />
  )
}