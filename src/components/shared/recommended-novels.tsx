'use client'

import { guestEntries } from "../reader/storage";
import { useEffect, useState } from "react";
import Link from "next/link";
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

export function RecommendedNovels({ currentNovelId, title = "Picked for your next read" }: { currentNovelId?: number; title?: string }) {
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
        setItems(ranked.slice(0, 6));
      })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [currentNovelId]);

  if (loaded && items.length === 0) return null;
  return <section className="mt-12" aria-label="Novel recommendations" aria-busy={!loaded}>
    <h2 className="mb-6 text-2xl font-bold text-gradient-indigo-violet">{title}</h2>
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
