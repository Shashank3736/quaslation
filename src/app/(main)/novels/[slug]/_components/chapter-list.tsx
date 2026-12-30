"use client"

import Link from 'next/link'
import React, { useMemo, useState } from 'react'
import type { getNovelChapters } from '@/lib/db/query'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Chapters = Awaited<ReturnType<typeof getNovelChapters>>
type Volumes = {
  number: number;
  title: string | null;
  chapters: {
    number: number;
    title: string;
    slug: string;
    premium: boolean;
    publicAt: Date | null;
  }[]
}[]

const getVolumes = (data: Chapters, volumes: Volumes) => {
  for(const chapter of data) {
    if(volumes.at(-1)?.number === chapter.volume.number) {
      volumes[volumes.length - 1].chapters.push(chapter);
    } else {
      volumes.push({
        ...chapter.volume,
        chapters: [chapter]
      })
    }
  }

  return volumes;
}

// Memoized chapter link component
const ChapterLink = React.memo<{
  novelSlug: string;
  chapter: {
    number: number;
    title: string;
    slug: string;
    premium: boolean;
    publicAt: Date | null;
  };
}>(({ novelSlug, chapter }) => (
  <Link
    key={chapter.slug}
    href={`/novels/${novelSlug}/${chapter.slug}`}
    className="group flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-border bg-card hover:bg-accent/50 hover:border-primary/50 transition-all duration-200"
  >
    <div className="min-w-0 grow basis-32">
      <div className="font-medium">
        {chapter.number}. {chapter.title}
      </div>
    </div>
    {chapter.premium && (
      <div className="flex min-w-0 flex-col items-start gap-1">
        <Badge className="bg-gradient-to-r-indigo-violet text-white">Early access</Badge>
        {chapter.publicAt ? <time className="text-xs text-muted-foreground" dateTime={new Date(chapter.publicAt).toISOString()}>Unlocks {new Date(chapter.publicAt).toUTCString()}</time> : <span className="text-xs text-muted-foreground">Unlock date pending</span>}
      </div>
    )}
  </Link>
))

ChapterLink.displayName = 'ChapterLink'

// Memoized volume card component
const VolumeCard = React.memo<{
  volume: Volumes[number];
  novelSlug: string;
}>(({ volume, novelSlug }) => (
  <Card className="glass">
    <CardHeader>
      {volume.number >= 0 ? (
        <CardTitle className="text-xl text-gradient-indigo-violet">
          {`Volume ${volume.number}`+(volume.title ? `: ${volume.title}`:"")}
        </CardTitle>
      ):null}
    </CardHeader>
    <CardContent>
      <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3'>
        {volume.chapters.map(chap => (
          <ChapterLink key={chap.slug} novelSlug={novelSlug} chapter={chap} />
        ))}
      </div>
    </CardContent>
  </Card>
))

VolumeCard.displayName = 'VolumeCard'

const PAGE_SIZE = 100;

export default function ChapterList({ novelSlug, data }: { novelSlug: string, data: Chapters }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return data;
    return data.filter(row => row.title.toLowerCase().includes(term) || String(row.number) === term);
  }, [data, query]);
  const volumes = useMemo(() => getVolumes(matches.slice(0, limit), []), [matches, limit]);

  return (
    <div className="space-y-6">
      <Input type="search" aria-label="Search published chapters" placeholder="Search by chapter title or number"
        value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
      {!matches.length && <p role="status">{query.trim() ? "No matching chapters." : "No published chapters yet."}</p>}
      {volumes.map(volume => (
        <VolumeCard key={volume.number} volume={volume} novelSlug={novelSlug} />
      ))}
      {matches.length > limit && (
        <Button variant="outline" onClick={() => setLimit(count => count + PAGE_SIZE)}>Show more chapters</Button>
      )}
    </div>
  );
}
