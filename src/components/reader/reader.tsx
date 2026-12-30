"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, Maximize, Minimize, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { defaults, isEarlier, resolvePassage, type Book, type Entry, type Position, type Preferences } from "@/lib/reading";
import { guestEntries, loadReader, postReader, saveGuestSettings, writeGuest } from "./storage";
import { Settings } from "./settings";
import "./reader.css";

type Props = {
  owner: string | null;
  book: Book & { chapterId: number; revisionId: number };
  chapterTitle: string;
  children: ReactNode;
};

const fonts = {
  Literary: 'Georgia, "Times New Roman", serif',
  Classic: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
  Sans: 'system-ui, sans-serif',
  Mono: 'ui-monospace, monospace',
};

export function Reader({ owner, book, chapterTitle, children }: Props) {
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
  return <section ref={root} className="reader" data-theme={settings.theme} data-focus={fullscreen} style={style}>
    <div ref={toolbar} className="reader-tools">
      <Link href={`/novels/${book.slug}`} className="flex min-w-0 items-center gap-2 hover:underline"><BookOpen size={18} className="shrink-0" /><span className="truncate">{book.title}</span></Link>
      <span className="ml-auto tabular-nums">{percent}%</span>
      <details ref={panel} className="relative">
        <summary aria-label="Reading settings" className="cursor-pointer list-none rounded-full p-3 hover:bg-current/10"><SlidersHorizontal size={18} /></summary>
        <div className="reader-panel">
          <h2 className="mb-4 font-semibold">Reading settings</h2>
          <Settings value={settings} change={changeSettings} />
          <p className="mt-4 text-xs opacity-80">Use ← and → to change chapters. Esc closes settings.</p>
          {!error && <p className="mt-2 text-xs">{owner ? "Syncs with your account" : "Saved on this device"}</p>}
        </div>
      </details>
      <button aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} onClick={toggleScreen} className="rounded-full p-3 hover:bg-current/10">
        {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
      </button>
      <progress aria-label="Chapter progress" value={percent} max="100" />
    </div>
    <div className="reader-column">
      <header className="mb-10 border-b border-current/20 pb-8">
        <p className="text-sm font-medium uppercase tracking-[0.18em] opacity-75">Chapter {book.number}</p>
        <h1 className="mt-3 text-[1.8em] leading-tight font-semibold tracking-tight">{chapterTitle}</h1>
      </header>
      {importable && <p className="mb-5 text-sm">This browser has a guest position. <Link href="/library" className="underline">Review it in your library</Link></p>}
      <article ref={article} aria-label="Chapter content">{children}</article>
    </div>
    {(notice || error || rereading) && <div role="status" className="reader-message">
      {error || (rereading ? <>Rereading · Your main place is safe. <button className="font-semibold underline" onClick={() => resumeHere.current()}>Continue from here</button></> : notice)}
    </div>}
  </section>;
}
