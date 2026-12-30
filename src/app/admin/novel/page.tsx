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
    <div className='mx-4 space-y-4'>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
            className='glass p-6 rounded-lg border border-white/15 hover:bg-accent/50 transition-colors block'
          >
            <h3 className="font-medium text-lg">{novel.title}</h3>
            {missing.length > 0 ? <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><Badge variant="outline">Metadata needs review</Badge><span>Missing: {missing.join(", ")}</span></p> : <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">Catalog metadata filled</p>}
          </Link>
          );
        })}
      </div>
      <Button asChild className="bg-gradient-to-r-indigo-violet text-white hover:opacity-90 transition-opacity">
        <Link href={"novel/create"}>+ Create Novel</Link>
      </Button>
    </div>
  )
}

export default NovelPage
