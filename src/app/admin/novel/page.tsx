import { requireAdminProfile } from "@/lib/auth/server";
import React from 'react'
import { getNovelList } from './server'
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const NovelPage = async () => {
  await requireAdminProfile();
  const novels = await getNovelList();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E0D6] pb-5 dark:border-[#272531]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Admin</p>
          <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.25rem] font-medium leading-tight tracking-[-0.03em]">Novels</h1>
        </div>
        <Button asChild>
          <Link href="novel/create">+ Create Novel</Link>
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {novels.map(novel => {
          const kinds = new Set(novel.terms.map(({ term }) => term.kind));
          const missing = [
            !novel.originalTitle && "original title",
            !novel.originalLanguage && "language",
            !novel.workType && "type",
            novel.originalStatus === "UNKNOWN" && "original status",
            novel.translationStatus === "UNKNOWN" && "translation status",
            novel.totalChapterCount === null && "chapter total",
            !novel.credits.length && "credits",
            !novel.sources.length && "source URL",
            !kinds.has("GENRE") && "genre",
            !novel.publishedAt && "novel publication date",
          ].filter((item): item is string => !!item);
          return (
          <Link
            key={novel.id}
            href={`novel/${novel.id}/edit`}
            className="block rounded-[5px] border border-[#E4DDD3] bg-white p-5 transition-colors hover:border-[#B7C2EB] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8]"
          >
            <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug">{novel.title}</h3>
            {missing.length > 0 ? <p className="mt-3 flex flex-wrap items-center gap-2 text-xs leading-5 text-[#655F6D] dark:text-[#AAA5B7]"><Badge variant="outline">Metadata needs review</Badge><span>Missing: {missing.join(", ")}</span></p> : <p className="mt-3 text-xs font-medium text-[#1F5A3A] dark:text-[#BDEBCF]">Catalog metadata filled</p>}
          </Link>
          );
        })}
      </div>
    </div>
  )
}

export default NovelPage
