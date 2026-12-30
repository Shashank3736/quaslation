"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { positionSchema, type AccountState, type Entry } from "@/lib/reading";
import { chapterUrl, forgetGuest, guestEntries, loadReader, postReader, saveGuestSettings } from "./storage";
import { Settings } from "./settings";

function place(entry: Entry) {
  return `Chapter ${entry.number} · ${entry.percent}%`;
}

export function ContinueReading({ owner, library = false, novelId, variant = "default", limit = 3 }: {
  owner: string | null;
  library?: boolean;
  novelId?: number;
  variant?: "default" | "editorial";
  limit?: number;
}) {
  const [state, setState] = useState<AccountState>();
  const [guests, setGuests] = useState<Entry[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(false);

  useEffect(() => {
    let active = true;
    loadReader(owner, novelId).then(data => {
      if (!active) return;
      setState(data);
      if (owner) {
        try { setGuests(guestEntries(novelId)); } catch { /* Local saves are optional. */ }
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
      setGuests(guestEntries());
      setMessage("Position imported. Open the chapter to resume.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setPending(false); }
  }

  async function saveSettings() {
    if (!state) return;
    setPending(true);
    try {
      if (owner) {
        await postReader(owner, { kind: "settings", settings: state.settings, version: state.settingsVersion });
        setState({ ...state, settingsVersion: state.settingsVersion + 1 });
      } else saveGuestSettings(state.settings);
      setMessage("Reading settings saved.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setPending(false); }
  }

  if (!state) return library && <p role="status">{message || "Loading your reading positions…"}</p>;
  const { entries } = state;
  if (novelId) return entries[0] && <Button asChild><Link href={chapterUrl(entries[0])}>Resume · {place(entries[0])}</Link></Button>;
  if (!library && !entries.length && !guests.length) return null;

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
          {visible.map(entry => <article key={entry.novelId} className="flex h-full min-w-0 flex-col gap-4 rounded-[5px] border border-[#E2DBD0] bg-white p-5 dark:border-[#34323E] dark:bg-[#201F29]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746D7D] dark:text-[#A8A3B5]">Chapter {entry.number}</span>
              <span className="shrink-0 rounded-full bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#2E4BA8] dark:bg-[#1D2A47] dark:text-[#B6CCFF]">{entry.percent}%</span>
            </div>
            <h3 className="line-clamp-2 font-[family-name:var(--font-newsreader)] text-[1.35rem] font-semibold leading-snug tracking-[-0.015em]">
              <Link href={chapterUrl(entry)} className="rounded-[2px] transition-colors hover:text-[#3F52CE] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3F52CE] dark:hover:text-[#A9B9FF] dark:focus-visible:outline-[#93A5FF]">{entry.title}</Link>
            </h3>
            <div className="mt-auto space-y-4">
              <progress
                className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-[#ECE6DD] accent-[#617AFF] [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#617AFF] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-[#ECE6DD] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#617AFF] dark:bg-[#34323E] dark:accent-[#93A5FF] dark:[&::-moz-progress-bar]:bg-[#93A5FF] dark:[&::-webkit-progress-bar]:bg-[#34323E] dark:[&::-webkit-progress-value]:bg-[#93A5FF]"
                aria-label={`Reading progress for ${entry.title}`}
                value={entry.percent}
                max={100}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE8DF] pt-3 dark:border-[#2C2A35]">
                <time dateTime={new Date(entry.updatedAt).toISOString()} className="text-xs text-[#746D7D] dark:text-[#A8A3B5]">Last read {formatDistanceToNow(entry.updatedAt, { addSuffix: true })}</time>
                <Button variant="editorial" size="sm" asChild className="shrink-0 px-3.5">
                  <Link href={chapterUrl(entry)}>Resume chapter {entry.number}</Link>
                </Button>
              </div>
            </div>
          </article>)}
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
      {!library && <Link href="/library" className="flex items-center gap-2 text-sm font-medium underline">Your library <ArrowRight size={16} /></Link>}
    </div>
    {library && !entries.length && <p className="text-muted-foreground">Start a chapter and your place will appear here.</p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {(library ? entries : entries.slice(0, 3)).map(entry => <Link key={entry.novelId} href={chapterUrl(entry)}
        className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm transition-colors hover:border-primary">
        <span className="flex items-center gap-2 text-sm text-muted-foreground"><Bookmark size={16} />{place(entry)}</span>
        <strong className="line-clamp-2 grow font-serif text-xl">{entry.title}</strong>
        <progress className="h-1 w-full accent-indigo-500" aria-label={entry.title} value={entry.percent} max="100" />
      </Link>)}
    </div>
    {message && <p role="status" className="font-medium">{message}</p>}
    {owner && guests.length > 0 && <div className="space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Guest progress on this browser</h3>
      <p className="text-sm">Only import your own reading. Each imported position moves from this browser to your account.</p>
      {!library ? <Link className="inline-block underline" href="/library">Review guest progress</Link> :
        !review ? <Button onClick={() => setReview(true)}>Review positions</Button> :
        guests.map(entry => {
          const current = entries.find(row => row.novelId === entry.novelId);
          return <div key={entry.novelId} className="space-y-2 border-t pt-3">
            <strong>{entry.title}</strong>
            <p>Guest · {place(entry)}</p>
            {current && <p>Account · {place(current)}</p>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} variant="outline" onClick={() => {
                setGuests(guests.filter(item => item.novelId !== entry.novelId));
                setMessage("Guest progress stayed on this browser. You can review it again later.");
              }}>{current ? "Keep account position" : "Skip import"}</Button>
              <Button disabled={pending} onClick={() => importPlace(entry, current)}>
                {current ? "Replace with guest position" : "Import position"}
              </Button>
            </div>
          </div>;
        })}
    </div>}
    {library && <details className="rounded-xl border bg-card p-5">
      <summary className="cursor-pointer font-semibold">Reading settings</summary>
      <fieldset className="mt-4 max-w-md space-y-5" disabled={pending}>
        <Settings value={state.settings} change={settings => setState({ ...state, settings })} />
        <Button onClick={saveSettings}>Save settings</Button>
      </fieldset>
    </details>}
  </section>;
}
