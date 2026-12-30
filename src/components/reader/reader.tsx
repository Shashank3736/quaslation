"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Maximize, Minimize, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { defaults, isEarlier, resolvePassage, type Book, type Entry, type Position, type Preferences } from "@/lib/reading";
import { guestEntries, loadReader, postReader, saveGuestSettings, writeGuest } from "./storage";
import { Settings } from "./settings";

type Props = {
  owner: string | null;
  book: Book & { chapterId: number; revisionId: number };
  chapterTitle: string;
  volumeNumber?: number | null;
  publishedAt?: Date | string | null;
  children: ReactNode;
};

const themes: Record<Preferences["theme"], string> = {
  System: "bg-[#FBF8F3] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]",
  Light: "bg-[#FFFAF0] text-[#20242E] [color-scheme:light]",
  Sepia: "bg-[#F6ECD8] text-[#463728] [color-scheme:light]",
  Dark: "bg-[#181B23] text-[#E4E1D9] [color-scheme:dark]",
};

function formatReaderDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

const fonts = {
  Literary: 'Georgia, "Times New Roman", serif',
  Classic: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
  Sans: 'system-ui, sans-serif',
  Mono: 'ui-monospace, monospace',
};

export function Reader({ owner, book, chapterTitle, volumeNumber, publishedAt, children }: Props) {
  const root = useRef<HTMLElement>(null);
  const article = useRef<HTMLElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    let active = true;
    loadReader(owner, book.novelId).then(data => {
      if (!active) return;
      saved.current = data.entries[0];
      settingsVersion.current = data.settingsVersion;
      setSettings(data.settings);
      if (owner) {
        try { setImportable(guestEntries(book.novelId).length > 0); }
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
  }, [owner, book.novelId]);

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

  useLayoutEffect(() => {
    if (!ready || !article.current || !toolbar.current) return;
    const body = article.current;
    const bar = toolbar.current;
    const nodes = Array.from(body.querySelectorAll<HTMLElement>("[data-passage]"));
    if (!nodes.length) return;
    const anchors = nodes.map(node => node.dataset.passage!);
    let index = 0;
    let timer = 0;
    let frame = 0;
    let active = true;
    let engaged = false;
    let blocked = !writable.current;
    let restoring = true;
    let inFlight = false;
    let pending: { point: Position; replace: boolean } | undefined;
    let lastWrite = "";
    const start = saved.current;
    let shouldRestore = false;
    let changedPassage = false;
    if (start?.chapterId === book.chapterId) {
      index = resolvePassage(anchors, start, book.revisionId);
      if (index < 0) {
        index = 0;
        changedPassage = true;
        setNotice("This passage changed in a newer edition. We’ve opened the chapter at the beginning.");
        window.scrollTo({ top: 0, behavior: "instant" });
      } else {
        shouldRestore = true;
      }
    } else if (start && start.serial > book.serial) {
      setRereading(true);
    }

    function measure() {
      const bounds = body.getBoundingClientRect();
      const line = bar.getBoundingClientRect().bottom + 32;
      // The toolbar and discussion never contribute to the chapter percentage.
      const percent = Math.max(0, Math.min(100, Math.round(
        (line - bounds.top) / Math.max(1, bounds.height) * 100
      )));
      setPercent(percent);
      let left = 0, right = nodes.length;
      while (left < right) {
        const mid = Math.floor((left + right) / 2);
        if (nodes[mid].getBoundingClientRect().top <= line) left = mid + 1;
        else right = mid;
      }
      index = Math.max(0, left - 1);
      return { novelId: book.novelId, chapterId: book.chapterId, revisionId: book.revisionId,
        paragraph: index, anchor: anchors[index], percent };
    }
    function restore() {
      if (!shouldRestore) return;
      restoring = true;
      const top = nodes[index].getBoundingClientRect().top;
      window.scrollBy({ top: top - bar.offsetHeight - 24, behavior: "instant" });
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { measure(); restoring = false; });
    }
    align.current = restore;
    if (shouldRestore) restore();
    else { measure(); restoring = false; }

    let latestPoint: Position | undefined;
    async function drain() {
      if (inFlight || blocked || !pending) return;
      const { point, replace } = pending;
      pending = undefined;
      const key = point.paragraph + "/" + point.percent;
      if (!replace && key === lastWrite) return;
      const old = saved.current;
      const version = old?.version ?? 0;
      const earlier = isEarlier(old, book.serial, point);
      if (active) setRereading(earlier && !replace);
      inFlight = true;
      try {
        const next = { ...book, ...point, version: version + 1, updatedAt: Date.now() };
        if (owner) {
          const result = await postReader(owner, { kind: "progress", version, point, intent: replace ? "replace" : "read" });
          if (result === "reread") { lastWrite = key; return; }
        } else {
          if (earlier && !replace) return;
          writeGuest(next);
        }
        lastWrite = key;
        saved.current = next;
        if (active && replace) setNotice("Your main reading position has been updated.");
      } catch (e) {
        blocked = true;
        if (active) setError((e as Error).message);
      } finally {
        inFlight = false;
        if (pending) void drain();
      }
    }
    function commit(replace = false) {
      if (blocked || !engaged || restoring) return;
      // Navigation can reset the viewport before React unmounts this chapter.
      const point = !replace && latestPoint ? latestPoint : measure();
      pending = { point, replace: replace || !!pending?.replace };
      engaged = false;
      void drain();
    }
    resumeHere.current = () => { engaged = true; commit(true); };
    function onScroll() {
      if (document.hidden || restoring) return;
      const box = body.getBoundingClientRect();
      const point = measure();
      if (box.top >= window.innerHeight || box.bottom < 0) return;
      latestPoint = point;
      shouldRestore = true;
      setRereading(isEarlier(saved.current, book.serial, point));
      engaged = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => commit(), 450);
    }
    // Only count a visible chapter after the reader has spent time with the text.
    const dwell = window.setTimeout(() => {
      const box = body.getBoundingClientRect();
      if (!changedPassage && !lastWrite && !document.hidden && document.hasFocus() && box.top < window.innerHeight && box.bottom > 0 && !restoring) {
        latestPoint = measure();
        engaged = true;
        commit();
      }
    }, 5000);
    const flush = () => { if (document.hidden) commit(); };
    const observer = new ResizeObserver(() => restore());
    observer.observe(body);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", flush);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(dwell);
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", flush);
      commit();
    };
  }, [ready, owner, book]);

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

  const style = {
    "--reader-font": fonts[settings.font], "--reader-size": settings.size / 16 + "rem",
    "--reader-line": settings.line / 100, "--reader-gap": settings.gap / 10 + "em",
    "--reader-width": settings.width + "ch",
  } as CSSProperties;
  const publishedDate = publishedAt ? new Date(publishedAt) : null;
  const publishedLabel = publishedDate ? `Published ${formatReaderDate(publishedDate)}` : "";
  const volumeLabel = typeof volumeNumber === "number" && volumeNumber >= 0 ? `Volume ${volumeNumber}` : "";
  const compactVolumeLabel = typeof volumeNumber === "number" && volumeNumber >= 0 ? `Vol. ${volumeNumber} · ` : "";
  const serifActive = settings.font === "Literary" || settings.font === "Classic";
  const controlButton = "rounded-[3px] px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";
  const iconButton = "flex size-9 items-center justify-center rounded-[4px] border border-current/20 text-current transition-colors hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

  return <section ref={root} className={`reader relative isolate ${themes[settings.theme]} ${fullscreen ? "min-h-dvh before:fixed before:inset-0 before:-z-10 before:bg-inherit before:content-['']" : ""}`} data-theme={settings.theme} data-focus={fullscreen} style={style}>
    <div ref={toolbar} className={`sticky z-30 border-b border-current/15 bg-inherit text-sm [font-family:var(--font-manrope)] ${fullscreen ? "top-0" : "top-[68px]"}`}>
      <div className="mx-auto flex max-w-[1024px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href={`/novels/${book.slug}`} className="flex min-w-0 items-center gap-2 rounded-[3px] font-semibold text-current opacity-80 transition-opacity hover:underline hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="max-w-[38vw] truncate sm:max-w-[280px]">{book.title}</span>
        </Link>
        <span className="hidden text-current/55 sm:inline" aria-hidden="true">·</span>
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-current/65 tabular-nums">
          {compactVolumeLabel}Chapter {book.number}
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

    <div className="mx-auto w-[min(var(--reader-width),calc(100%_-_2rem))] py-10 sm:w-[min(var(--reader-width),calc(100%_-_clamp(2rem,7vw,6rem)))] sm:py-16 [font-family:var(--reader-font)] [overflow-wrap:anywhere] text-[length:var(--reader-size)] leading-[var(--reader-line)] text-pretty">
      <header className="mb-10 border-b border-current/15 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 font-[family-name:var(--font-manrope)] text-[11px] font-semibold uppercase tracking-[0.14em] text-current/70">
          <span className="tabular-nums">{volumeLabel ? `${volumeLabel} · ` : ""}Chapter {book.number}</span>
          {publishedDate && (
            <time dateTime={publishedDate.toISOString()} suppressHydrationWarning className="font-medium normal-case tracking-normal text-current/55">
              {publishedLabel}
            </time>
          )}
        </div>
        <h1 className="mt-3 font-[family-name:var(--font-newsreader)] text-[clamp(1.9rem,5vw,2.6rem)] font-medium leading-[1.12] tracking-[-0.03em] text-balance">{chapterTitle}</h1>
      </header>

      {importable && <p className="mb-5 font-[family-name:var(--font-manrope)] text-sm text-current/75">This browser has a guest position. <Link href="/library" className="underline underline-offset-4">Review it in your library</Link></p>}

      <article
        ref={article}
        aria-label="Chapter content"
        className="[&_a]:underline [&_blockquote]:my-[var(--reader-gap)] [&_blockquote]:border-l-2 [&_blockquote]:border-current [&_blockquote]:pl-[1em] [&_hr]:mx-auto [&_hr]:my-[2em] [&_hr]:w-1/4 [&_hr]:opacity-40 [&_h1]:mb-[0.6em] [&_h1]:mt-[1.5em] [&_h1]:text-[1.25em] [&_h1]:font-semibold [&_h2]:mb-[0.6em] [&_h2]:mt-[1.5em] [&_h2]:text-[1.25em] [&_h2]:font-semibold [&_h3]:mb-[0.6em] [&_h3]:mt-[1.5em] [&_h3]:text-[1.25em] [&_h3]:font-semibold [&_h4]:mb-[0.6em] [&_h4]:mt-[1.5em] [&_h4]:text-[1.25em] [&_h4]:font-semibold [&_h5]:mb-[0.6em] [&_h5]:mt-[1.5em] [&_h5]:text-[1.25em] [&_h5]:font-semibold [&_h6]:mb-[0.6em] [&_h6]:mt-[1.5em] [&_h6]:text-[1.25em] [&_h6]:font-semibold [&_img]:my-[var(--reader-gap)] [&_ol]:my-[var(--reader-gap)] [&_ol]:pl-[1.4em] [&_ol]:[list-style:revert] [&_p]:my-[var(--reader-gap)] [&_pre]:my-[var(--reader-gap)] [&_pre]:block [&_pre]:overflow-x-auto [&_table]:my-[var(--reader-gap)] [&_table]:block [&_table]:overflow-x-auto [&_ul]:my-[var(--reader-gap)] [&_ul]:pl-[1.4em] [&_ul]:[list-style:revert] [&_[data-passage]]:my-[var(--reader-gap)]"
      >
        {children}
      </article>
    </div>

    {(notice || error || rereading) && <div role="status" className="sticky bottom-4 z-20 mx-auto mb-4 w-fit max-w-[calc(100%-2rem)] rounded-[6px] border border-current/20 bg-inherit px-4 py-2.5 text-center font-[family-name:var(--font-manrope)] text-sm shadow-lg">
      {error || (rereading ? <>Rereading · Your main place is safe. <button className="font-semibold underline underline-offset-4" onClick={() => resumeHere.current()}>Continue from here</button></> : notice)}
    </div>}
  </section>;
}
