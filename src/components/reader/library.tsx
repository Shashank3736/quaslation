"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { positionSchema, type AccountState, type Entry } from "@/lib/reading";
import { chapterUrl, forgetGuest, guestEntries, loadReader, postReader, saveGuestSettings } from "./storage";
import { Settings } from "./settings";

function place(entry: Entry) {
  return `Chapter ${entry.number} · ${entry.percent}%`;
}

export function ContinueReading({ owner, library = false, novelId }: {
  owner: string | null; library?: boolean; novelId?: number;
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
