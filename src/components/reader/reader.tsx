"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Maximize, MessageSquare, Minimize, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { chapterProgressPercent, defaults, isEarlier, resolvePassage, type Book, type Entry, type Position, type Preferences } from "@/lib/reading";
import {
  readerChapterPath,
  readerChapterResponseSchema,
  readerNovelPath,
  type ReaderChapter,
  type ReaderNovel,
} from "@/lib/reader";
import { guestEntries, loadReader, postReader, saveGuestSettings, writeGuest } from "./storage";
import { Settings } from "./settings";
import { ChapterSection } from "./chapter-section";
import { ChapterGate } from "../shared/chapter-gate";
import { ChapterNavigation } from "../shared/chapter-navigation";
import { CommentSection } from "../shared/comments/comment-section";
import { Button } from "../ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet";

type Props = {
  owner: string | null;
  novel: ReaderNovel;
  initialChapter: ReaderChapter;
  currentUser: { id: string } | null;
  endContent?: ReactNode;
};

type PendingWrite = { point: Position; chapter: ReaderChapter; replace: boolean };
type LatestPoint = { point: Position; chapter: ReaderChapter };
type ChapterItem = {
  chapter: ReaderChapter;
  content: HTMLElement;
  article: HTMLElement;
  nodes: HTMLElement[];
};

const themes: Record<Preferences["theme"], string> = {
  System: "bg-[#FBF8F3] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]",
  Light: "bg-[#FFFAF0] text-[#20242E] [color-scheme:light]",
  Sepia: "bg-[#F6ECD8] text-[#463728] [color-scheme:light]",
  Dark: "bg-[#181B23] text-[#E4E1D9] [color-scheme:dark]",
};

const fonts = {
  Literary: 'Georgia, "Times New Roman", serif',
  Classic: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
  Sans: 'system-ui, sans-serif',
  Mono: 'ui-monospace, monospace',
};

export function Reader({ owner, novel, initialChapter, currentUser, endContent }: Props) {
  const router = useRouter();
  const novelId = novel.id;
  const novelSlug = novel.slug;
  const novelTitle = novel.title;
  const novelThumbnail = novel.thumbnail;

  const root = useRef<HTMLElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDetailsElement>(null);
  const [settings, setSettings] = useState(defaults);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rereading, setRereading] = useState(false);
  const [importable, setImportable] = useState(false);
  const saved = useRef<Entry | undefined>(undefined);
  const settingsVersion = useRef(0);
  const preferenceQueue = useRef(Promise.resolve());
  const resumeHere = useRef<() => void>(() => {});
  const align = useRef<() => void>(() => {});
  const syncResize = useRef<(() => void) | null>(null);

  const [chapters, setChapters] = useState<ReaderChapter[]>(() => [initialChapter]);
  const [lockedNext, setLockedNext] = useState<ReaderChapter | null>(null);
  const [activeId, setActiveId] = useState(initialChapter.id);
  const [loadingNext, setLoadingNext] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const chaptersRef = useRef(chapters);
  const activeChapterRef = useRef(initialChapter);
  const lockedNextRef = useRef<ReaderChapter | null>(null);
  const loadedSlugs = useRef(new Set([initialChapter.slug]));
  const loadingNextRef = useRef(false);
  const loadAbort = useRef<AbortController | null>(null);
  const pendingScrollSlug = useRef<string | null>(null);

  useEffect(() => {
    chaptersRef.current = chapters;
  }, [chapters]);

  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  useEffect(() => {
    let active = true;
    loadReader(owner, novelId).then(data => {
      if (!active) return;
      saved.current = data.entries[0];
      settingsVersion.current = data.settingsVersion;
      setSettings(data.settings);
      if (owner) {
        try { setImportable(guestEntries(novelId).length > 0); }
        catch { /* Signed-in readers do not need local storage. */ }
      }
      writable.current = true;
      setReady(true);
    }).catch(e => {
      if (active) {
        writable.current = false;
        setReady(true);
        setError(e.message);
      }
    });
    return () => { active = false; };
  }, [owner, novelId]);

  function changeSettings(next: Preferences) {
    setSettings(next);
    if (!ready || !writable.current) return;
    if (!owner) {
      try { saveGuestSettings(next); } catch (e) { setError((e as Error).message); }
      return;
    }
    // Range controls can emit many changes while dragging. Only send the final value.
    window.clearTimeout(settingsTimer.current);
    const save = () => {
      pendingSettings.current = null;
      preferenceQueue.current = preferenceQueue.current.then(async () => {
        await postReader(owner, { kind: "settings", settings: next, version: settingsVersion.current });
        settingsVersion.current++;
      }).catch(e => setError(e.message));
    };
    pendingSettings.current = save;
    settingsTimer.current = window.setTimeout(save, 300);
  }
  const settingsTimer = useRef(0);
  const pendingSettings = useRef<(() => void) | null>(null);
  useEffect(() => {
    function flush() {
      window.clearTimeout(settingsTimer.current);
      pendingSettings.current?.();
    }
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);

  const updateLocation = useCallback((chapter: ReaderChapter) => {
    const path = readerChapterPath(novelSlug, chapter.slug);
    if (window.location.pathname + window.location.search + window.location.hash !== path) {
      window.history.replaceState(null, "", path);
    }
    document.title = `${chapter.volumeNumber >= 0 ? `Vol. ${chapter.volumeNumber} ` : ""}Chapter ${chapter.number} - ${novelTitle}`;
  }, [novelSlug, novelTitle]);

  const activateChapter = useCallback((chapter: ReaderChapter) => {
    if (activeChapterRef.current.id === chapter.id) return;
    activeChapterRef.current = chapter;
    setActiveId(chapter.id);
    updateLocation(chapter);
  }, [updateLocation]);

  const scrollElementToReadingLine = useCallback((element: HTMLElement) => {
    const bar = toolbar.current;
    const line = (bar?.getBoundingClientRect().bottom ?? 0) + 24;
    const top = window.scrollY + element.getBoundingClientRect().top - line;
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }, []);

  const scrollToChapter = useCallback((chapter: ReaderChapter) => {
    const element = root.current?.querySelector<HTMLElement>(`[data-reader-chapter="${chapter.id}"]`);
    if (!element) return false;
    activateChapter(chapter);
    scrollElementToReadingLine(element);
    return true;
  }, [activateChapter, scrollElementToReadingLine]);

  const scrollToLockedGate = useCallback((chapter: ReaderChapter) => {
    const element = root.current?.querySelector<HTMLElement>(`[data-reader-gate="${chapter.id}"]`);
    if (!element) return false;
    scrollElementToReadingLine(element);
    return true;
  }, [scrollElementToReadingLine]);

  const loadNext = useCallback(async () => {
    if (loadingNextRef.current || lockedNextRef.current) return;
    const current = chaptersRef.current;
    const last = current.at(-1);
    const next = last?.next;
    if (!next || loadedSlugs.current.has(next.slug)) return;

    loadingNextRef.current = true;
    setLoadingNext(true);
    setLoadError("");
    const controller = new AbortController();
    loadAbort.current = controller;
    try {
      const response = await fetch(`/api/chapters/${encodeURIComponent(novelSlug)}/${encodeURIComponent(next.slug)}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(response.status === 404
          ? "This chapter is no longer available."
          : "Couldn’t load the next chapter.");
      }
      const parsed = readerChapterResponseSchema.safeParse(await response.json());
      if (!parsed.success || parsed.data.chapter.slug !== next.slug) {
        throw new Error("Couldn’t load the next chapter.");
      }
      const nextChapter = parsed.data.chapter;
      if (nextChapter.html === null) {
        lockedNextRef.current = nextChapter;
        setLockedNext(nextChapter);
      } else {
        loadedSlugs.current.add(nextChapter.slug);
        const existing = chaptersRef.current;
        if (!existing.some(chapter => chapter.id === nextChapter.id)) {
          const updated = [...existing, nextChapter];
          chaptersRef.current = updated;
          setChapters(updated);
        }
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      if (pendingScrollSlug.current === next.slug) pendingScrollSlug.current = null;
      setLoadError(error instanceof Error ? error.message : "Couldn’t load the next chapter.");
    } finally {
      if (loadAbort.current === controller) {
        loadAbort.current = null;
        loadingNextRef.current = false;
        if (!controller.signal.aborted) setLoadingNext(false);
      }
    }
  }, [novelSlug]);

  useEffect(() => () => {
    loadAbort.current?.abort();
    loadAbort.current = null;
  }, []);

  const handlePrevious = useCallback((chapter: ReaderChapter) => {
    const previous = chapter.previous;
    if (!previous) return false;
    const loaded = chaptersRef.current.find(item => item.slug === previous.slug);
    return loaded ? scrollToChapter(loaded) : false;
  }, [scrollToChapter]);

  const handleNext = useCallback((chapter: ReaderChapter) => {
    const next = chapter.next;
    if (!next) return false;
    const loaded = chaptersRef.current.find(item => item.slug === next.slug);
    if (loaded) return scrollToChapter(loaded);
    const locked = lockedNextRef.current;
    if (locked?.slug === next.slug) return scrollToLockedGate(locked);
    pendingScrollSlug.current = next.slug;
    void loadNext();
    return true;
  }, [loadNext, scrollToChapter, scrollToLockedGate]);

  const goPrevious = useCallback(() => {
    const chapter = activeChapterRef.current;
    if (!chapter.previous) return;
    if (handlePrevious(chapter)) return;
    router.push(readerChapterPath(novelSlug, chapter.previous.slug));
  }, [handlePrevious, novelSlug, router]);

  const goNext = useCallback(() => {
    const chapter = activeChapterRef.current;
    if (chapter.next) handleNext(chapter);
  }, [handleNext]);

  useLayoutEffect(() => {
    const slug = pendingScrollSlug.current;
    if (!slug) return;
    const chapter = chapters.find(item => item.slug === slug);
    if (chapter) {
      if (scrollToChapter(chapter)) pendingScrollSlug.current = null;
      return;
    }
    if (lockedNext?.slug === slug && scrollToLockedGate(lockedNext)) pendingScrollSlug.current = null;
  }, [chapters, lockedNext, scrollToChapter, scrollToLockedGate]);

  const lastChapter = chapters.at(-1);
  const nextLink = lastChapter?.next ?? null;
  const hasMore = !!nextLink && !lockedNext;

  useEffect(() => {
    if (!hasMore || loadError || loadingNext) return;
    const element = sentinel.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadNext();
    }, { rootMargin: "1200px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, loadError, loadingNext, loadNext, chapters.length]);

  useLayoutEffect(() => {
    if (!ready || !root.current || !toolbar.current) return;
    const rootEl = root.current;
    const bar = toolbar.current;
    const nodesCache = new WeakMap<HTMLElement, HTMLElement[]>();
    const readingLine = () => bar.getBoundingClientRect().bottom + 32;

    function getItems(): ChapterItem[] {
      const items: ChapterItem[] = [];
      for (const content of Array.from(rootEl.querySelectorAll<HTMLElement>("[data-reader-chapter]"))) {
        const id = Number(content.dataset.readerChapter);
        const chapter = chaptersRef.current.find(item => item.id === id);
        if (!chapter) continue;
        const article = content.querySelector<HTMLElement>("[data-reader-article]");
        if (!article) continue;
        let nodes = nodesCache.get(article);
        if (!nodes) {
          nodes = Array.from(article.querySelectorAll<HTMLElement>("[data-passage]"));
          nodesCache.set(article, nodes);
        }
        if (nodes.length) items.push({ chapter, content, article, nodes });
      }
      return items;
    }

    let indexedChapterId = initialChapter.id;
    let index = 0;

    function measure() {
      const items = getItems();
      if (!items.length) return null;
      const line = readingLine();
      let active = items[0];
      for (const item of items) {
        if (item.content.getBoundingClientRect().top <= line) active = item;
        else break;
      }
      const bounds = active.article.getBoundingClientRect();
      const remainingScroll = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      const percent = chapterProgressPercent(bounds, line, window.innerHeight, remainingScroll);
      const nodes = active.nodes;
      let left = 0, right = nodes.length;
      while (left < right) {
        const mid = Math.floor((left + right) / 2);
        if (nodes[mid].getBoundingClientRect().top <= line) left = mid + 1;
        else right = mid;
      }
      const paragraph = Math.max(0, left - 1);
      const anchor = nodes[paragraph]?.dataset.passage;
      if (!anchor) return null;
      index = paragraph;
      indexedChapterId = active.chapter.id;
      return {
        chapter: active.chapter,
        article: active.article,
        point: {
          novelId,
          chapterId: active.chapter.id,
          revisionId: active.chapter.revisionId,
          paragraph,
          anchor,
          percent,
        } satisfies Position,
        percent,
      };
    }

    let shouldRestore = false;
    let changedPassage = false;
    let restoring = false;
    let mounted = true;
    let engaged = false;
    let blocked = !writable.current;
    let inFlight = false;
    let pending: PendingWrite | undefined;
    let lastWrite = "";
    let latestPoint: LatestPoint | undefined;
    let timer = 0;
    let frame = 0;

    const start = saved.current;
    if (start?.chapterId === initialChapter.id) {
      const initialItem = getItems().find(item => item.chapter.id === initialChapter.id);
      if (initialItem) {
        const anchors = initialItem.nodes.map(node => node.dataset.passage ?? "");
        const resolved = resolvePassage(anchors, start, initialChapter.revisionId);
        if (resolved < 0) {
          index = 0;
          changedPassage = true;
          setNotice("This passage changed in a newer edition. We’ve opened the chapter at the beginning.");
          window.scrollTo({ top: 0, behavior: "instant" });
        } else {
          index = resolved;
          shouldRestore = true;
        }
      }
    } else if (start && start.serial > initialChapter.serial) {
      setRereading(true);
    }

    function restore() {
      if (!shouldRestore) return;
      const items = getItems();
      const target = items.find(item => item.chapter.id === indexedChapterId) ?? items[0];
      if (!target) return;
      const node = target.nodes[Math.max(0, Math.min(index, target.nodes.length - 1))];
      if (!node) return;
      restoring = true;
      window.scrollBy({ top: Math.ceil(node.getBoundingClientRect().top - readingLine()), behavior: "instant" });
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!mounted) return;
        const current = measure();
        if (current) {
          setPercent(current.percent);
          activateChapter(current.chapter);
        }
        restoring = false;
      });
    }
    align.current = restore;

    if (shouldRestore) restore();
    else {
      const initial = measure();
      if (initial) setPercent(initial.percent);
      restoring = false;
    }

    async function drain() {
      if (inFlight || blocked || !pending) return;
      const { point, chapter, replace } = pending;
      pending = undefined;
      const key = `${point.chapterId}:${point.paragraph}/${point.percent}`;
      if (!replace && key === lastWrite) return;
      const old = saved.current;
      const version = old?.version ?? 0;
      const earlier = isEarlier(old, chapter.serial, point);
      if (mounted) setRereading(earlier && !replace);
      inFlight = true;
      try {
        const nextBook: Book = {
          novelId, title: novelTitle, slug: novelSlug, thumbnail: novelThumbnail,
          chapterSlug: chapter.slug, serial: chapter.serial, number: chapter.number,
        };
        const next: Entry = { ...nextBook, ...point, version: version + 1, updatedAt: Date.now() };
        if (owner) {
          const result = await postReader(owner, { kind: "progress", version, point, intent: replace ? "replace" : "read" });
          if (result === "reread") { lastWrite = key; return; }
        } else {
          if (earlier && !replace) return;
          writeGuest(next);
        }
        lastWrite = key;
        saved.current = next;
        if (mounted && replace) setNotice("Your main reading position has been updated.");
      } catch (e) {
        blocked = true;
        if (mounted) setError((e as Error).message);
      } finally {
        inFlight = false;
        if (pending) void drain();
      }
    }

    function commit(replace = false) {
      if (blocked || !engaged || restoring) return;
      let data: LatestPoint | null = !replace && latestPoint ? latestPoint : null;
      if (!data) {
        const current = measure();
        if (!current) return;
        data = { point: current.point, chapter: current.chapter };
      }
      // Navigation can reset the viewport before React unmounts this chapter.
      pending = { ...data, replace: replace || !!pending?.replace };
      engaged = false;
      void drain();
    }
    resumeHere.current = () => { engaged = true; commit(true); };

    function onScroll() {
      if (document.hidden || restoring) return;
      const current = measure();
      if (!current) return;
      activateChapter(current.chapter);
      setPercent(current.percent);
      const box = current.article.getBoundingClientRect();
      if (box.top >= window.innerHeight || box.bottom < 0) return;
      latestPoint = { point: current.point, chapter: current.chapter };
      shouldRestore = true;
      setRereading(isEarlier(saved.current, current.chapter.serial, current.point));
      engaged = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => commit(), 450);
    }

    // Only count a visible chapter after the reader has spent time with the text.
    const dwell = window.setTimeout(() => {
      if (!changedPassage && !lastWrite && !document.hidden && document.hasFocus() && !restoring) {
        const current = measure();
        if (!current) return;
        const box = current.article.getBoundingClientRect();
        if (box.top < window.innerHeight && box.bottom > 0) {
          setPercent(current.percent);
          latestPoint = { point: current.point, chapter: current.chapter };
          engaged = true;
          commit();
        }
      }
    }, 5000);
    const flush = () => { commit(); };
    const visibility = () => { if (document.hidden) commit(); };

    const observed = new Set<Element>();
    const sizes = new Map<Element, { width: number; height: number }>();
    const resizeObserver = new ResizeObserver(entries => {
      if (!mounted) return;
      let changed = false;
      for (const entry of entries) {
        const next = { width: entry.contentRect.width, height: entry.contentRect.height };
        const previous = sizes.get(entry.target);
        if (previous && (previous.width !== next.width || previous.height !== next.height)) changed = true;
        sizes.set(entry.target, next);
      }
      if (changed) restore();
    });
    function syncObserved() {
      if (!observed.has(bar)) {
        observed.add(bar);
        resizeObserver.observe(bar);
      }
      for (const article of Array.from(rootEl.querySelectorAll<HTMLElement>("[data-reader-article]"))) {
        if (!observed.has(article)) {
          observed.add(article);
          resizeObserver.observe(article);
        }
      }
    }
    syncResize.current = syncObserved;
    syncObserved();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      window.clearTimeout(dwell);
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      if (syncResize.current === syncObserved) syncResize.current = null;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", visibility);
      commit();
    };
  }, [ready, owner, novelId, novelTitle, novelSlug, novelThumbnail, initialChapter.id, initialChapter.revisionId, initialChapter.serial, activateChapter]);

  useLayoutEffect(() => {
    syncResize.current?.();
  }, [chapters]);

  useLayoutEffect(() => { align.current(); }, [settings, fullscreen]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === document.documentElement);
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (panel.current?.open) {
        panel.current.open = false;
        panel.current.querySelector("summary")?.focus();
      } else if (!document.fullscreenElement) setFullscreen(false);
    }
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("reader-focus", fullscreen);
    return () => { document.body.classList.remove("reader-focus"); };
  }, [fullscreen]);

  async function toggleScreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (fullscreen) setFullscreen(false);
    else if (document.fullscreenEnabled && root.current) {
      try { await document.documentElement.requestFullscreen(); } catch { setFullscreen(true); }
    } else setFullscreen(true);
  }

  const activeChapter = chapters.find(chapter => chapter.id === activeId) ?? chapters[0];
  const previousHref = activeChapter.previous ? readerChapterPath(novelSlug, activeChapter.previous.slug) : undefined;
  const nextHref = activeChapter.next ? readerChapterPath(novelSlug, activeChapter.next.slug) : undefined;
  const style = {
    "--reader-font": fonts[settings.font], "--reader-size": settings.size / 16 + "rem",
    "--reader-line": settings.line / 100, "--reader-gap": settings.gap / 10 + "em",
    "--reader-width": settings.width + "ch",
  } as CSSProperties;
  const compactVolumeLabel = activeChapter.volumeNumber >= 0 ? `Vol. ${activeChapter.volumeNumber} · ` : "";
  const serifActive = settings.font === "Literary" || settings.font === "Classic";
  const controlButton = "rounded-[3px] px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";
  const iconButton = "flex size-9 items-center justify-center rounded-[4px] border border-current/20 text-current transition-colors hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

  return <section ref={root} className={`reader relative isolate ${themes[settings.theme]} ${fullscreen ? "min-h-dvh before:fixed before:inset-0 before:-z-10 before:bg-inherit before:content-['']" : ""}`} data-theme={settings.theme} data-focus={fullscreen} style={style}>
    <div ref={toolbar} className={`sticky z-30 border-b border-current/15 bg-inherit text-sm [font-family:var(--font-manrope)] ${fullscreen ? "top-0" : "top-[68px]"}`}>
      <div className="mx-auto flex max-w-[1024px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href={readerNovelPath(novelSlug)} className="flex min-w-0 items-center gap-2 rounded-[3px] font-semibold text-current opacity-80 transition-opacity hover:underline hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="max-w-[38vw] truncate sm:max-w-[280px]">{novelTitle}</span>
        </Link>
        <span className="hidden text-current/55 sm:inline" aria-hidden="true">·</span>
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-current/65 tabular-nums">
          {compactVolumeLabel}Chapter {activeChapter.number}
        </span>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2" role="toolbar" aria-label="Reading preferences">
          <div className="inline-flex items-center rounded-[4px] border border-current/20 p-0.5">
            <button type="button" aria-pressed={serifActive} onClick={() => changeSettings({ ...settings, font: "Literary" })} className={`${controlButton} ${serifActive ? "bg-current/10 text-current" : "text-current opacity-60 hover:opacity-100"}`}>
              Serif
            </button>
            <button type="button" aria-pressed={settings.font === "Sans"} onClick={() => changeSettings({ ...settings, font: "Sans" })} className={`${controlButton} ${settings.font === "Sans" ? "bg-current/10 text-current" : "text-current opacity-60 hover:opacity-100"}`}>
              Sans
            </button>
          </div>

          <div className="inline-flex items-center rounded-[4px] border border-current/20">
            <button type="button" aria-label="Decrease font size" disabled={settings.size <= 14} onClick={() => changeSettings({ ...settings, size: Math.max(14, settings.size - 1) })} className="min-h-8 px-2.5 text-xs font-semibold text-current transition-colors hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-35">
              A−
            </button>
            <span className="h-4 w-px bg-current/20" aria-hidden="true" />
            <button type="button" aria-label="Increase font size" disabled={settings.size >= 36} onClick={() => changeSettings({ ...settings, size: Math.min(36, settings.size + 1) })} className="min-h-8 px-2.5 text-xs font-semibold text-current transition-colors hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-35">
              A+
            </button>
          </div>

          <span className="px-1 text-xs font-medium tabular-nums text-current/70">{percent}%</span>

          <button type="button" aria-label={`Chapter ${activeChapter.number} discussion`} aria-haspopup="dialog" aria-expanded={discussionOpen} title={`Chapter ${activeChapter.number} discussion`} onClick={() => setDiscussionOpen(true)} className={iconButton}>
            <MessageSquare size={16} aria-hidden="true" />
          </button>

          <details ref={panel} className="relative">
            <summary aria-label="Reading settings" className={`${iconButton} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              <SlidersHorizontal size={16} aria-hidden="true" />
            </summary>
            <div className={`absolute right-0 top-[calc(100%+0.5rem)] z-40 max-h-[75dvh] w-[min(21rem,calc(100vw-2rem))] overflow-auto rounded-[8px] border border-current/20 p-5 shadow-xl ${themes[settings.theme]}`}>
              <h2 className="mb-4 font-[family-name:var(--font-newsreader)] text-xl font-semibold">Reading settings</h2>
              <Settings value={settings} change={changeSettings} />
              <p className="mt-4 text-xs leading-5 text-current/65">Use ← and → to change chapters. Esc closes settings.</p>
              {!error && <p className="mt-1 text-xs text-current/65">{owner ? "Syncs with your account" : "Saved on this device"}</p>}
            </div>
          </details>

          <button type="button" aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} onClick={toggleScreen} className={iconButton}>
            {fullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <progress aria-label="Chapter progress" value={percent} max="100" className="absolute inset-x-0 bottom-0 h-[3px] w-full appearance-none bg-current/10 accent-current [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-current" />
    </div>

    {importable && <p className="mx-auto w-[min(var(--reader-width),calc(100%_-_2rem))] pt-6 font-[family-name:var(--font-manrope)] text-sm text-current/75 sm:w-[min(var(--reader-width),calc(100%_-_clamp(2rem,7vw,6rem)))]">This browser has a guest position. <Link href="/library" className="underline underline-offset-4">Review it in your library</Link></p>}

    {chapters.map(chapter => <ChapterSection key={chapter.id} chapter={chapter} />)}

    {hasMore && <div ref={sentinel} className="mx-auto flex min-h-28 w-full max-w-[752px] flex-col items-center justify-center gap-3 px-4 py-8 text-center font-[family-name:var(--font-manrope)] text-sm sm:px-6">
      {loadingNext ? (
        <p role="status" className="text-current/65">Loading next chapter…</p>
      ) : loadError ? (
        <div role="alert" className="flex flex-col items-center gap-3">
          <p className="text-current/75">{loadError}</p>
          <Button variant="editorialOutline" onClick={() => void loadNext()}>Retry</Button>
        </div>
      ) : (
        <Button variant="editorialOutline" onClick={() => void loadNext()}>Load next chapter</Button>
      )}
    </div>}

    {lockedNext && <div data-reader-gate={lockedNext.id}>
      <ChapterGate chapter={lockedNext} novelSlug={novelSlug} />
    </div>}

    {!hasMore && endContent}

    <ChapterNavigation
      previousLink={previousHref}
      nextLink={nextHref}
      onPrevious={activeChapter.previous ? goPrevious : undefined}
      onNext={activeChapter.next ? goNext : undefined}
    />

    <Sheet open={discussionOpen} onOpenChange={setDiscussionOpen}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-[#FBF8F3] p-0 text-[#1D1A24] sm:max-w-[44rem] dark:bg-[#111015] dark:text-[#F3EFE7]">
        <SheetHeader className="sr-only">
          <SheetTitle>Chapter {activeChapter.number} discussion</SheetTitle>
          <SheetDescription>Comments for chapter {activeChapter.number}: {activeChapter.title}</SheetDescription>
        </SheetHeader>
        <CommentSection key={activeChapter.id} novelId={novelId} novelSlug={novelSlug} chapterSlug={activeChapter.slug} currentUser={currentUser} />
      </SheetContent>
    </Sheet>

    {(notice || error || rereading) && <div role="status" className="fixed inset-x-0 bottom-4 z-40 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-[6px] border border-current/20 bg-inherit px-4 py-2.5 text-center font-[family-name:var(--font-manrope)] text-sm shadow-lg">
      {error || (rereading ? <>Rereading · Your main place is safe. <button className="font-semibold underline underline-offset-4" onClick={() => resumeHere.current()}>Continue from here</button></> : notice)}
    </div>}
  </section>;
}
