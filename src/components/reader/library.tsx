"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Bookmark, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NovelCover } from "@/components/shared/novel-cover";
import { readerChapterPath, readerNovelPath } from "@/lib/reader";
import { positionSchema, type AccountState, type Entry, type ReadingEntry } from "@/lib/reading";
import { chapterUrl, enrichReadingEntries, forgetGuest, guestEntries, loadReader, postReader, saveGuestSettings } from "./storage";
import { Settings } from "./settings";

const progressClass =
  "h-1.5 w-full appearance-none overflow-hidden rounded-full bg-[#ECE6DD] accent-[#617AFF] [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#617AFF] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-[#ECE6DD] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#617AFF] dark:bg-[#34323E] dark:accent-[#93A5FF] dark:[&::-moz-progress-bar]:bg-[#93A5FF] dark:[&::-webkit-progress-bar]:bg-[#34323E] dark:[&::-webkit-progress-value]:bg-[#93A5FF]";

type EntryView =
  | { kind: "resume"; href: string; status: string; action: string; percent: number }
  | { kind: "next"; href: string; status: string; action: string; percent: number; nextNumber: number }
  | { kind: "checking"; href: string; status: string; action: string; percent: number }
  | { kind: "complete"; href: null; status: string; action: string; percent: number };

function entryView(entry: ReadingEntry): EntryView {
  if (entry.percent < 100) {
    return {
      kind: "resume",
      href: chapterUrl(entry),
      status: `Chapter ${entry.number} · ${entry.percent}%`,
      action: `Resume chapter ${entry.number}`,
      percent: entry.percent,
    };
  }
  if (entry.nextChapter === undefined) {
    return {
      kind: "checking",
      href: readerNovelPath(entry.slug),
      status: `Chapter ${entry.number} finished`,
      action: "View novel",
      percent: 100,
    };
  }
  if (entry.nextChapter) {
    const next = entry.nextChapter;
    return {
      kind: "next",
      href: readerChapterPath(entry.slug, next.slug),
      status: `Chapter ${entry.number} complete · Chapter ${next.number} available`,
      action: `Continue to chapter ${next.number}`,
      percent: 100,
      nextNumber: next.number,
    };
  }
  return {
    kind: "complete",
    href: null,
    status: "All chapters read",
    action: "Completed",
    percent: 100,
  };
}

function place(entry: ReadingEntry) {
  return entryView(entry).status;
}

function CompletedBadge({ detail = false }: { detail?: boolean }) {
  return <span role="status" className="inline-flex w-fit items-center gap-1.5 rounded-[4px] border border-[#BFD3C2] bg-[#EEF7EF] px-3 py-2 text-sm font-semibold text-[#245A31] dark:border-[#33543B] dark:bg-[#17251A] dark:text-[#A8DDB3]">
    <Check className="size-4" aria-hidden="true" />
    {detail ? "Completed · All chapters read" : "Completed"}
  </span>;
}

function ReadingAction({ href, label }: { href: string; label: string }) {
  return <Button variant="editorial" size="lg" asChild className="gap-2">
    <Link href={href}>{label}<ArrowRight className="size-4" aria-hidden="true" /></Link>
  </Button>;
}

export function ContinueReading({ owner, library = false, novelId, variant = "default", limit = 3, fallbackChapter }: {
  owner: string | null;
  library?: boolean;
  novelId?: number;
  variant?: "default" | "editorial" | "library";
  limit?: number;
  fallbackChapter?: { href: string; label: string };
}) {
  const [state, setState] = useState<AccountState>();
  const [guests, setGuests] = useState<ReadingEntry[]>([]);
  const [message, setMessage] = useState("");
  const [settingsMessage, setSettingsMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(false);
  const isLibrary = library || variant === "library";

  useEffect(() => {
    let active = true;
    loadReader(owner, novelId).then(data => {
      if (!active) return;
      setState(data);
      if (data.entries.some(entry => entry.nextChapter === undefined)) {
        void enrichReadingEntries(data.entries).then(entries => {
          if (!active) return;
          setState(current => current ? { ...current, entries } : current);
        });
      }
      if (owner) {
        let guestList: ReadingEntry[] = [];
        try { guestList = guestEntries(novelId); } catch { /* Local saves are optional. */ }
        setGuests(guestList);
        if (guestList.some(entry => entry.nextChapter === undefined)) {
          void enrichReadingEntries(guestList).then(entries => { if (active) setGuests(entries); });
        }
      }
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [owner, novelId]);

  async function importPlace(entry: Entry, old?: Entry) {
    if (!owner) return;
    setPending(true);
    try {
      await postReader(owner, { kind: "progress", intent: old ? "replaceImport" : "import",
        point: positionSchema.parse(entry), version: old?.version ?? 0 });
      setState(await loadReader(owner));
      forgetGuest(entry);
      const remaining = guestEntries();
      setGuests(remaining);
      if (remaining.some(row => row.nextChapter === undefined)) {
        void enrichReadingEntries(remaining).then(setGuests);
      }
      setMessage("Position imported. Open the chapter to resume.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setPending(false); }
  }

  async function saveSettings() {
    if (!state) return;
    setPending(true);
    setSettingsMessage("");
    try {
      if (owner) {
        await postReader(owner, { kind: "settings", settings: state.settings, version: state.settingsVersion });
        setState({ ...state, settingsVersion: state.settingsVersion + 1 });
      } else saveGuestSettings(state.settings);
      setSettingsMessage("Reading settings saved.");
    } catch (error) { setSettingsMessage((error as Error).message); }
    finally { setPending(false); }
  }

  if (!state) {
    if (isLibrary) return <section className="border-b border-[#E7E0D6] dark:border-[#272531]">
      <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <p role="status" className="rounded-[5px] border border-dashed border-[#D8D0C6] p-6 text-sm text-[#655F6D] dark:border-[#34323F] dark:text-[#AAA5B7]">{message || "Loading your reading positions…"}</p>
      </div>
    </section>;
    if (novelId && fallbackChapter) return <ReadingAction href={fallbackChapter.href} label={fallbackChapter.label} />;
    return null;
  }
  const { entries } = state;
  if (novelId) {
    const entry = entries[0];
    if (entry) {
      const view = entryView(entry);
      if (view.kind === "complete") return <CompletedBadge detail />;
      return <ReadingAction href={view.href} label={view.action} />;
    }
    if (fallbackChapter) return <ReadingAction href={fallbackChapter.href} label={fallbackChapter.label} />;
    return null;
  }
  if (!isLibrary && !entries.length && !guests.length) return null;

  if (isLibrary) {
    const settingsSummary = `${state.settings.font} · ${state.settings.size}px · ${state.settings.line}%`;
    return <div className="flex flex-col">
      <section className="border-b border-[#E7E0D6] bg-[#FBF8F3] dark:border-[#272531] dark:bg-[#111015]" aria-labelledby="continue-reading-heading">
        <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="continue-reading-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">Continue reading</h2>
              <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Pick up right where you left off.</p>
            </div>
            <span className="self-start text-xs font-medium tabular-nums text-[#746D7D] dark:text-[#A8A3B5] sm:self-auto">
              {entries.length} {entries.length === 1 ? "novel" : "novels"} tracked
            </span>
          </div>

          {entries.length > 0 ? <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {entries.map(entry => {
              const view = entryView(entry);
              return <article key={entry.novelId} className="flex h-full min-w-0 flex-col gap-4 rounded-[5px] border border-[#E2DBD0] bg-white p-5 transition-colors hover:border-[#B7C2EB] dark:border-[#34323E] dark:bg-[#201F29] dark:hover:border-[#5B69A8]">
                <div className="flex gap-4">
                  <Link href={readerNovelPath(entry.slug)} aria-label={`View novel: ${entry.title}`} className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-[3px] border border-[#E4DDD3] bg-[#F1EDE7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3F52CE] dark:border-[#34323F] dark:bg-[#24232E] dark:focus-visible:outline-[#93A5FF]">
                    <NovelCover src={entry.thumbnail} fallback="brand" showFallbackLabel={false} alt={`Cover art for ${entry.title}`} sizes="80px" className="object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#746D7D] tabular-nums dark:text-[#A8A3B5]">{view.status}</p>
                    <h3 className="mt-1.5 line-clamp-2 font-[family-name:var(--font-newsreader)] text-[1.2rem] font-semibold leading-snug tracking-[-0.015em]">
                      <Link href={readerNovelPath(entry.slug)} className="rounded-[2px] transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">{entry.title}</Link>
                    </h3>
                  </div>
                </div>
                <div className="mt-auto flex flex-col gap-3">
                  <progress className={progressClass} aria-label={`Reading progress for ${entry.title}`} value={view.percent} max={100} />
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE8DF] pt-3 dark:border-[#2C2A35]">
                    <time dateTime={new Date(entry.updatedAt).toISOString()} className="text-xs text-[#746D7D] dark:text-[#A8A3B5]">Last read {formatDistanceToNow(entry.updatedAt, { addSuffix: true })}</time>
                    {view.kind === "resume" || view.kind === "next" ? (
                      <Button variant={view.kind === "next" ? "editorial" : "editorialOutline"} size="sm" asChild className="shrink-0 px-3.5">
                        <Link href={view.href} aria-label={view.kind === "next" ? view.action : `Resume ${entry.title}`}>{view.kind === "next" ? "Next chapter" : "Resume"}</Link>
                      </Button>
                    ) : view.kind === "checking" ? (
                      <span role="status" className="text-xs font-medium text-[#746D7D] dark:text-[#A8A3B5]">Checking…</span>
                    ) : (
                      <CompletedBadge />
                    )}
                  </div>
                </div>
              </article>;
            })}
          </div> : <p className="mt-7 rounded-[5px] border border-dashed border-[#D8D0C6] bg-white/60 p-6 text-sm leading-6 text-[#655F6D] dark:border-[#34323F] dark:bg-[#1B1A22] dark:text-[#AAA5B7]">
            {owner && guests.length > 0 ? "No account reading positions yet. Guest progress on this browser is ready to import below." : <>Start a chapter and your place will appear here. <Link href="/novels" className="rounded-[2px] font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">Browse the catalog</Link></>}
          </p>}

          {message && <p role="status" className="mt-4 text-sm font-medium text-[#1D1A24] dark:text-[#F3EFE7]">{message}</p>}

          {owner && guests.length > 0 && <div className="mt-6 rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22]">
            <div className="flex flex-col gap-1">
              <h3 className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">Guest progress on this browser</h3>
              <p className="text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Only import your own reading. Each imported position moves from this browser to your account.</p>
            </div>
            {!review ? <Button variant="editorialOutline" className="mt-4" onClick={() => setReview(true)}>Review positions</Button> : <div className="mt-4 flex flex-col gap-4">
              {guests.map(entry => {
                const current = entries.find(row => row.novelId === entry.novelId);
                return <div key={entry.novelId} className="flex flex-col gap-3 border-t border-[#EEE8DF] pt-4 first:border-t-0 first:pt-0 dark:border-[#2C2A35]">
                  <div className="flex flex-col gap-1">
                    <strong className="font-[family-name:var(--font-newsreader)] text-lg font-semibold">{entry.title}</strong>
                    <p className="text-xs leading-5 text-[#655F6D] dark:text-[#AAA5B7]">Guest · {place(entry)} · <time dateTime={new Date(entry.updatedAt).toISOString()}>Updated {formatDistanceToNow(entry.updatedAt, { addSuffix: true })}</time></p>
                    {current && <p className="text-xs leading-5 text-[#655F6D] dark:text-[#AAA5B7]">Account · {place(current)} · <time dateTime={new Date(current.updatedAt).toISOString()}>Updated {formatDistanceToNow(current.updatedAt, { addSuffix: true })}</time></p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={pending} variant="editorialOutline" size="sm" onClick={() => {
                      setGuests(guests.filter(item => item.novelId !== entry.novelId));
                      setMessage("Guest progress stayed on this browser. You can review it again later.");
                    }}>{current ? "Keep account position" : "Skip import"}</Button>
                    <Button disabled={pending} variant="editorial" size="sm" onClick={() => importPlace(entry, current)}>
                      {current ? "Replace with guest position" : "Import position"}
                    </Button>
                  </div>
                </div>;
              })}
            </div>}
          </div>}

          <details className="group mt-8 rounded-[5px] border border-[#E4DDD3] bg-white dark:border-[#302E3A] dark:bg-[#1B1A22]">
            <summary className="flex cursor-pointer list-none flex-col gap-1.5 p-5 [&::-webkit-details-marker]:hidden sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="font-[family-name:var(--font-newsreader)] text-xl font-semibold">Reading settings</span>
              <span className="flex items-center gap-2 text-xs text-[#746D7D] dark:text-[#A8A3B5]">
                <span>{settingsSummary}</span>
                <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>
            <div className="border-t border-[#EEE8DF] p-5 dark:border-[#2C2A35]">
              <fieldset disabled={pending} className="flex flex-col gap-5">
                <div className="max-w-2xl text-[#1D1A24] dark:text-[#F3EFE7]">
                  <Settings value={state.settings} change={settings => { setState({ ...state, settings }); setSettingsMessage(""); }} />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="editorial" onClick={saveSettings} disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
                  {settingsMessage && <p role="status" className="text-sm text-[#655F6D] dark:text-[#AAA5B7]">{settingsMessage}</p>}
                </div>
              </fieldset>
            </div>
          </details>
        </div>
      </section>
    </div>;
  }

  if (variant === "editorial") {
    const visible = entries.slice(0, limit);
    return <section className="border-b border-[#E7E0D6] bg-[#F5F1EB] dark:border-[#272531] dark:bg-[#17161D]" aria-labelledby="continue-reading-heading">
      <div className="mx-auto w-full max-w-[1024px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="continue-reading-heading" className="font-[family-name:var(--font-newsreader)] text-[1.9rem] font-medium leading-tight tracking-[-0.025em] sm:text-4xl">Continue reading</h2>
            <p className="mt-2 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">Pick up where you left off.</p>
          </div>
          <Link href="/library" className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[3px] text-sm font-semibold text-[#3F52CE] underline-offset-4 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF] sm:self-auto">
            Open library <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {visible.length > 0 && <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
          {visible.map(entry => {
            const view = entryView(entry);
            const badge = view.kind === "next" ? "New chapter" : view.kind === "complete" ? "Completed" : view.kind === "checking" ? "Finished" : `${view.percent}%`;
            const heading = view.kind === "next" ? `Chapter ${entry.number} complete` : view.kind === "complete" ? "All chapters read" : `Chapter ${entry.number}`;
            return <article key={entry.novelId} className="flex h-full min-w-0 flex-col gap-4 rounded-[5px] border border-[#E2DBD0] bg-white p-5 dark:border-[#34323E] dark:bg-[#201F29]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746D7D] dark:text-[#A8A3B5]">{heading}</span>
                <span className="shrink-0 rounded-full bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#2E4BA8] dark:bg-[#1D2A47] dark:text-[#B6CCFF]">{badge}</span>
              </div>
              <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-[1.35rem] font-semibold leading-snug tracking-[-0.015em]">
                <Link href={view.href ?? readerNovelPath(entry.slug)} className="rounded-[2px] transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">{entry.title}</Link>
              </h3>
              <div className="mt-auto space-y-4">
                <progress className={progressClass} aria-label={`Reading progress for ${entry.title}`} value={view.percent} max={100} />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE8DF] pt-3 dark:border-[#2C2A35]">
                  <time dateTime={new Date(entry.updatedAt).toISOString()} className="text-xs text-[#746D7D] dark:text-[#A8A3B5]">Last read {formatDistanceToNow(entry.updatedAt, { addSuffix: true })}</time>
                  {view.kind === "resume" || view.kind === "next" ? (
                    <Button variant="editorial" size="sm" asChild className="shrink-0 px-3.5">
                      <Link href={view.href}>{view.action}</Link>
                    </Button>
                  ) : view.kind === "checking" ? (
                    <span role="status" className="text-xs font-medium text-[#746D7D] dark:text-[#A8A3B5]">Checking…</span>
                  ) : (
                    <CompletedBadge />
                  )}
                </div>
              </div>
            </article>;
          })}
        </div>}

        {owner && guests.length > 0 && <p className="mt-5 text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
          Guest progress on this browser is ready to import. <Link href="/library" className="rounded-[2px] font-semibold text-[#3F52CE] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:text-[#9FB0FF] dark:focus-visible:outline-[#93A5FF]">Review guest progress</Link>
        </p>}
        {message && <p role="status" className="mt-4 text-sm font-medium text-[#1D1A24] dark:text-[#F3EFE7]">{message}</p>}
      </div>
    </section>;
  }

  return <section className="my-8 space-y-5" aria-label="Continue reading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-semibold tracking-tight">Continue reading</h2>
      {!isLibrary && <Link href="/library" className="flex items-center gap-2 text-sm font-medium underline">Your library <ArrowRight size={16} /></Link>}
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {entries.slice(0, 3).map(entry => {
        const view = entryView(entry);
        return <Link key={entry.novelId} href={view.href ?? readerNovelPath(entry.slug)}
          className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm transition-colors hover:border-primary">
          <span className="flex items-center gap-2 text-sm text-muted-foreground"><Bookmark size={16} />{view.status}</span>
          <strong className="line-clamp-2 grow font-serif text-xl">{entry.title}</strong>
          <progress className="h-1 w-full accent-indigo-500" aria-label={entry.title} value={view.percent} max="100" />
        </Link>;
      })}
    </div>
    {message && <p role="status" className="font-medium">{message}</p>}
    {owner && guests.length > 0 && <div className="space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Guest progress on this browser</h3>
      <p className="text-sm">Only import your own reading. Each imported position moves from this browser to your account.</p>
      <Link className="inline-block underline" href="/library">Review guest progress</Link>
    </div>}
  </section>;
}
