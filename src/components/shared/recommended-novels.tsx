'use client'

import { guestEntries } from "../reader/storage";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NovelCover } from "@/components/shared/novel-cover";

const HISTORY_KEY = "quaslation:novel-discovery-history:v1";
type Recommendation = {
  id: number; slug: string; title: string; thumbnail: string | null; description: string;
  genres: string[]; tags: string[]; translationStatus: string; publishedChapterCount: number;
  publicChapterCount: number; totalChapterCount: number | null; publicProgress: number | null;
  nextUnlockAt: string | null; ratingAverage: number | null; ratingCount: number; staffPick: boolean;
};

function statusLabel(status: string) {
  return status === "UNKNOWN" ? "Status unknown" : status.charAt(0) + status.slice(1).toLowerCase();
}

function plainText(value: string) {
  return value.replace(/\\n|\\r/g, " ").replace(/\s+/g, " ").trim();
}

export function NovelVisitTracker({ novelId, guest }: { novelId: number; guest: boolean }) {
  useEffect(() => {
    if (!guest) return;
    try {
      const old = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as unknown;
      const ids = Array.isArray(old) ? old.filter((id): id is number => Number.isSafeInteger(id)) : [];
      localStorage.setItem(HISTORY_KEY, JSON.stringify([novelId, ...ids.filter(id => id !== novelId)].slice(0, 30)));
    } catch {
      // Discovery still falls back to public editorial picks if storage is unavailable.
    }
  }, [novelId, guest]);
  return null;
}

export function RecommendedNovels({
  currentNovelId,
  title = "Picked for your next read",
  variant = "default",
  limit = 6,
  columns = 4,
  embedded = false,
  compact = false,
  headingId = "homepage-recommendations",
}: {
  currentNovelId?: number;
  title?: string;
  variant?: "default" | "editorial";
  limit?: number;
  columns?: 2 | 4;
  embedded?: boolean;
  compact?: boolean;
  headingId?: string;
}) {
  const [items, setItems] = useState<Recommendation[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    let history: number[] = [];
    try {
      const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as unknown;
      if (Array.isArray(stored)) history = stored.filter((id): id is number => Number.isSafeInteger(id)).slice(0, 30);
    } catch {
      history = [];
    }
    const params = new URLSearchParams();
    if (currentNovelId) params.set("current", String(currentNovelId));
    fetch(`/api/recommendations?${params}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() as Promise<{ signedIn: boolean; contextTerms: string[]; items: Recommendation[] }> : { signedIn: false, contextTerms: [], items: [] })
      .then(({ signedIn, contextTerms, items: data }) => {
        if (!active) return;
        let localHistory = signedIn ? [] : history;
        if (!signedIn && currentNovelId) {
          localHistory = [currentNovelId, ...localHistory.filter(id => id !== currentNovelId)].slice(0, 30);
          try { localStorage.setItem(HISTORY_KEY, JSON.stringify(localHistory)); } catch { /* Keep the public fallback. */ }
        }
        const seen = new Set(localHistory);
        if (!signedIn) {
          try { for (const entry of guestEntries().slice(0, 30)) seen.add(entry.novelId); }
          catch { /* Storage is optional for discovery. */ }
        }
        const interests = new Map<string, number>();
        for (const term of contextTerms) interests.set(term, 1);
        for (const item of data) if (seen.has(item.id)) {
          for (const term of [...item.genres, ...item.tags]) interests.set(term, (interests.get(term) ?? 0) + 1);
        }
        const baseline = new Map(data.map((item, index) => [item.id, index]));
        const ranked = [...data].sort((a, b) => {
          const affinity = (item: Recommendation) => [...item.genres, ...item.tags].reduce((score, term) => score + (interests.get(term) ?? 0), 0);
          const difference = affinity(b) - affinity(a);
          return difference || (baseline.get(a.id) ?? 0) - (baseline.get(b.id) ?? 0);
        });
        setItems(ranked.slice(0, limit));
      })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [currentNovelId, limit]);

  if (loaded && items.length === 0) return null;

  if (variant === "editorial") {
    const skeletonCount = Math.max(1, Math.min(limit, compact ? 2 : columns));
    const gridClass = compact
      ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
      : columns === 2
        ? "grid grid-cols-2 gap-3 sm:gap-5"
        : "grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4";
    const heading = <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-xl">
        <h2 id={headingId} className={compact ? "font-[family-name:var(--font-newsreader)] text-2xl font-medium leading-tight tracking-[-0.025em]" : "font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl"}>{title}</h2>
        <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-[15px]">Editorial picks and reader favorites from across the catalog.</p>
      </div>
      {!(compact && embedded) && <Link href="/novels" className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF] sm:self-auto">
        Explore all novels <ArrowRight className="size-4" aria-hidden="true" />
      </Link>}
    </div>;
    const content = <>
      {heading}

      {!loaded ? <>
        <span className="sr-only">Loading recommendations…</span>
        <div className={`${gridClass} ${compact ? "mt-5" : "mt-7"}`} aria-hidden="true">
          {Array.from({ length: skeletonCount }).map((_, index) => compact
            ? <div key={index} className="flex h-full gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-3 dark:border-[#302E3A] dark:bg-[#1B1A22]">
              <div className="aspect-[2/3] w-20 shrink-0 animate-pulse rounded-[3px] bg-[#EFEAE3] dark:bg-[#25242F]" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-3 w-1/3 animate-pulse rounded-sm bg-[#EFEAE3] dark:bg-[#25242F]" />
                <div className="h-5 w-4/5 animate-pulse rounded-sm bg-[#EFEAE3] dark:bg-[#25242F]" />
                <div className="mt-auto h-px w-full bg-[#EEE8DF] dark:bg-[#2C2A35]" />
              </div>
            </div>
            : <div key={index} className="flex h-full flex-col gap-2.5 rounded-[5px] border border-[#E4DDD3] bg-white p-2.5 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:gap-3 sm:p-3">
              <div className="aspect-[2/3] w-full animate-pulse rounded-[3px] bg-[#EFEAE3] dark:bg-[#25242F]" />
              <div className="h-3 w-1/3 animate-pulse rounded-sm bg-[#EFEAE3] dark:bg-[#25242F]" />
              <div className="h-5 w-4/5 animate-pulse rounded-sm bg-[#EFEAE3] dark:bg-[#25242F]" />
              <div className="hidden h-4 w-full animate-pulse rounded-sm bg-[#EFEAE3] dark:bg-[#25242F] sm:block" />
              <div className="mt-auto h-px w-full bg-[#EEE8DF] dark:bg-[#2C2A35]" />
            </div>)}
        </div>
      </> : <div className={`${gridClass} ${compact ? "mt-5" : "mt-7"}`}>
        {items.map(item => compact
          ? <Link key={item.id} href={`/novels/${item.slug}`} title={item.title} className="group flex h-full gap-4 rounded-[5px] border border-[#E4DDD3] bg-white p-3 transition-colors hover:border-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#93A5FF] dark:focus-visible:outline-[#93A5FF]">
            <div className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-[3px] border border-[#E4DDD3] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E]">
              <NovelCover src={item.thumbnail} fallback="brand" alt={`Cover art for ${item.title}`} sizes="80px" className="object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[10px] font-semibold uppercase tracking-[0.1em] text-[#746D7D] dark:text-[#A8A3B5]">{item.genres[0] ?? item.tags[0] ?? "Translated fiction"}</span>
                {item.ratingAverage !== null && <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#655F6D] dark:text-[#AAA5B7]" aria-label={`Rated ${item.ratingAverage.toFixed(1)} out of 5 from ${item.ratingCount} public ${item.ratingCount === 1 ? "rating" : "ratings"}`}>★ {item.ratingAverage.toFixed(1)}</span>}
              </div>
              <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-lg font-semibold leading-snug tracking-[-0.01em] transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF]">{item.title}</h3>
              {item.description && <p className="hidden text-xs leading-5 text-[#655F6D] dark:text-[#AAA5B7] line-clamp-2 sm:block">{plainText(item.description)}</p>}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-[#EEE8DF] pt-2 text-[10px] font-medium leading-4 text-[#746D7D] dark:border-[#2C2A35] dark:text-[#A8A3B5]">
                <span className="whitespace-nowrap tabular-nums">{item.publicChapterCount} public {item.publicChapterCount === 1 ? "chapter" : "chapters"}</span>
                <span className="shrink-0">{statusLabel(item.translationStatus)}</span>
              </div>
            </div>
          </Link>
          : <Link key={item.id} href={`/novels/${item.slug}`} title={item.title} className="group flex h-full flex-col gap-2.5 rounded-[5px] border border-[#E4DDD3] bg-white p-2.5 transition-colors hover:border-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:border-[#302E3A] dark:bg-[#1B1A22] dark:hover:border-[#93A5FF] dark:focus-visible:outline-[#93A5FF] sm:gap-3 sm:p-3">
            <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] border border-[#E4DDD3] bg-[#F1EDE7] dark:border-[#34323F] dark:bg-[#24232E]">
              <NovelCover src={item.thumbnail} fallback="brand" alt={`Cover art for ${item.title}`} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw" className="object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
              {item.nextUnlockAt && <span className="absolute bottom-2 left-2 inline-flex rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold leading-none text-[#2947B5] shadow-sm backdrop-blur dark:bg-[#14131A]/95 dark:text-[#B9C9FF]" title={`Next public unlock ${new Date(item.nextUnlockAt).toLocaleDateString()}`}>Early access</span>}
            </div>
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="truncate text-[10px] font-semibold uppercase tracking-[0.1em] text-[#746D7D] dark:text-[#A8A3B5] sm:text-[11px] sm:tracking-[0.12em]">{item.genres[0] ?? item.tags[0] ?? "Translated fiction"}</span>
              {item.ratingAverage !== null && <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#655F6D] dark:text-[#AAA5B7] sm:text-xs" aria-label={`Rated ${item.ratingAverage.toFixed(1)} out of 5 from ${item.ratingCount} public ${item.ratingCount === 1 ? "rating" : "ratings"}`}>★ {item.ratingAverage.toFixed(1)}</span>}
            </div>
            <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-[1.1rem] font-semibold leading-snug tracking-[-0.01em] transition-colors group-hover:text-[#3F52CE] dark:group-hover:text-[#A9B9FF] sm:text-xl">{item.title}</h3>
            {item.description && <div className="hidden sm:block"><p className="line-clamp-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">{plainText(item.description)}</p></div>}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-[#EEE8DF] px-0.5 pt-3 text-[10px] font-medium leading-4 text-[#746D7D] dark:border-[#2C2A35] dark:text-[#A8A3B5]">
              <span className="whitespace-nowrap tabular-nums">{item.publicChapterCount} public {item.publicChapterCount === 1 ? "chapter" : "chapters"}</span>
              <span className="shrink-0">{statusLabel(item.translationStatus)}</span>
            </div>
          </Link>)}
      </div>}
    </>;
    return <section className={embedded ? "flex flex-col" : "border-b border-[#E7E0D6] dark:border-[#272531]"} aria-labelledby={headingId} aria-busy={!loaded}>
      {embedded ? content : <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">{content}</div>}
    </section>;
  }

  return <section className="mt-12" aria-label="Novel recommendations" aria-busy={!loaded}>
    <h2 className="mb-6 font-[family-name:var(--font-newsreader)] text-2xl font-semibold tracking-[-0.015em]">{title}</h2>
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(item => <Link key={item.id} href={`/novels/${item.slug}`} className="block h-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
        <Card className="h-full overflow-hidden transition-transform hover:-translate-y-1 hover:shadow-lg">
          <div className="relative aspect-[16/9] overflow-hidden bg-muted">
            <NovelCover src={item.thumbnail} alt={`Cover art for ${item.title}`} sizes="(max-width: 768px) 100vw, 33vw" />
            {item.staffPick && <Badge className="absolute left-3 top-3">Staff pick</Badge>}
          </div>
          <CardHeader className="pb-2"><CardTitle className="line-clamp-2 text-lg">{item.title}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="line-clamp-3 text-sm text-muted-foreground">{item.description}</p>
            <div className="flex flex-wrap gap-1.5">{item.genres.slice(0, 3).map(genre => <Badge variant="secondary" key={genre}>{genre}</Badge>)}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{item.translationStatus === "UNKNOWN" ? "Translation status unknown" : item.translationStatus.toLowerCase()}</span>
              <span>{item.publicChapterCount} public chapters</span>
              {item.totalChapterCount === null ? <span>Total unknown</span> : <span>{item.totalChapterCount} known chapters</span>}
              {item.ratingAverage !== null && <span>★ {item.ratingAverage.toFixed(1)} ({item.ratingCount})</span>}
              {item.nextUnlockAt && <time dateTime={item.nextUnlockAt}>{`Early access · unlocks ${new Date(item.nextUnlockAt).toLocaleDateString()}`}</time>}
            </div>
          </CardContent>
        </Card>
      </Link>)}
    </div>
  </section>;
}
