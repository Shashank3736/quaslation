import { ChapterPage } from '@/components/shared/chapter-page';
import { getChapterBySlug, getChapterSlugMany } from '@/lib/db/query';
import { shortifyString } from '@/lib/utils';
import { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import React from 'react';
import { CommentSection } from '@/components/shared/comments/comment-section';
import { getCurrentProfile } from '@/lib/auth/server';

export const revalidate = 86400; // 24 hours

export async function generateStaticParams() {
  return await getChapterSlugMany();
}


export async function generateMetadata({ params }:{ params: Promise<{ chapter: string }>}): Promise<Metadata> {
  const paramsResolved = await params;
  const getCacheData = unstable_cache(getChapterBySlug, [], {
    tags: [`chapter:update:content:${paramsResolved.chapter}`],
    revalidate: 7*24*3600
  });
  const chapter = await getCacheData(paramsResolved.chapter);
  return {
    title: `${chapter.volumeNumber < 0 ? "":`Vol. ${chapter.volumeNumber} `}Chapter ${chapter.number} - ${chapter.novelTitle}`,
    description: chapter.title+"\n"+shortifyString(chapter.textContent, 400)
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string, chapter: string }>}) {
  const paramsResolved = await params;
  const getCacheData = unstable_cache(getChapterBySlug, [], {
    tags: [`chapter:update:${paramsResolved.chapter}`],
    revalidate: 24*3600
  });
  const chapter = await getCacheData(paramsResolved.chapter);
  const currentProfile = await getCurrentProfile();
  
  return (
    <ChapterPage 
      chapter={chapter} 
      novelSlug={paramsResolved.slug}
      commentSection={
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