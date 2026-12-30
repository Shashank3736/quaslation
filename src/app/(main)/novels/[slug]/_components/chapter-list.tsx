"use client"

import Link from "next/link"
import React, { useMemo, useState } from "react"
import { Search } from "lucide-react"
import type { getNovelChapters } from "@/lib/db/query"
import { Button } from "@/components/ui/button"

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
      });
    }
  }

  return volumes;
}

function formatUnlock(value: Date | string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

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
    href={`/novels/${novelSlug}/${chapter.slug}`}
    title={chapter.title}
    className="group flex items-start justify-between gap-3 rounded-[4px] border border-[#E4DDD3] bg-white p-3.5 transition-colors hover:border-[#B7C2EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#5B69A8] dark:focus-visible:outline-[#93A5FF]"
  >
    <span className="min-w-0 text-sm font-medium leading-6 text-[#1D1A24] transition-colors group-hover:text-[#3F52CE] dark:text-[#F3EFE7] dark:group-hover:text-[#A9B9FF]">
      <span className="tabular-nums">{chapter.number}.</span> {chapter.title}
    </span>
    {chapter.premium && (
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="inline-flex rounded-full bg-[#FFF0E8] px-2.5 py-1 text-[10px] font-semibold leading-none text-[#8F4A22] dark:bg-[#30221D] dark:text-[#FFC5A3]">
          Early access
        </span>
        {chapter.publicAt ? (
          <time
            className="text-[10px] tabular-nums text-[#746D7D] dark:text-[#A8A3B5]"
            dateTime={new Date(chapter.publicAt).toISOString()}
            suppressHydrationWarning
          >
            Unlocks {formatUnlock(chapter.publicAt)}
          </time>
        ) : (
          <span className="text-[10px] text-[#746D7D] dark:text-[#A8A3B5]">Unlock date pending</span>
        )}
      </span>
    )}
  </Link>
))

ChapterLink.displayName = "ChapterLink"

const VolumeGroup = React.memo<{
  volume: Volumes[number];
  novelSlug: string;
}>(({ volume, novelSlug }) => (
  <div className="flex flex-col gap-4">
    {volume.number >= 0 && (
      <h3 className="border-b border-[#E7E0D6] pb-2 font-[family-name:var(--font-newsreader)] text-xl font-semibold leading-snug tracking-[-0.01em] dark:border-[#272531]">
        Volume {volume.number}{volume.title ? `: ${volume.title}` : ""}
      </h3>
    )}
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {volume.chapters.map(chap => (
        <ChapterLink key={chap.slug} novelSlug={novelSlug} chapter={chap} />
      ))}
    </div>
  </div>
))

VolumeGroup.displayName = "VolumeGroup"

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
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 id="chapters-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">
            Chapters
          </h2>
          <span className="text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5]">
            {data.length} {data.length === 1 ? "chapter" : "chapters"}
          </span>
        </div>

        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Search published chapters</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#746D7D] dark:text-[#A8A3B5]" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search published chapters"
            placeholder="Search by chapter title or number"
            value={query}
            onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }}
            className="h-10 w-full rounded-[4px] border border-[#DDD5CA] bg-white pl-9 pr-3 text-sm text-[#1D1A24] outline-none transition-colors placeholder:text-[#8A8392] focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#1B1A22] dark:text-[#F3EFE7] dark:placeholder:text-[#8F899B] dark:focus:border-[#93A5FF] dark:focus:ring-[#93A5FF]/25"
          />
        </label>
      </div>

      {!matches.length && <p role="status" className="rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-6 text-sm text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
        {query.trim() ? "No matching chapters." : "No published chapters yet."}
      </p>}

      {volumes.map(volume => (
        <VolumeGroup key={volume.number} volume={volume} novelSlug={novelSlug} />
      ))}

      {matches.length > limit && (
        <div className="flex justify-start">
          <Button variant="editorialOutline" onClick={() => setLimit(count => count + PAGE_SIZE)}>
            Show more chapters
          </Button>
        </div>
      )}
    </div>
  );
}
