import { defaults, entrySchema, preferences, type AccountState, type Entry, type Mutation, type Preferences, type ReadingEntry, type ReadingStatusItem } from "@/lib/reading";

const prefix = "quaslation:guest:v4:";
const positions = prefix + "position:";
const settingsKey = prefix + "preferences";
const storageError = "Browser storage is unavailable. Your place and settings won’t be saved.";

export function guestEntries(novelId?: number) {
  try {
    const keys = novelId ? [positions + novelId] : Object.keys(localStorage).filter(key => key.startsWith(positions));
    const entries: ReadingEntry[] = [];
    for (const key of keys) {
      try {
        const value = entrySchema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
        if (value.success && key === positions + value.data.novelId) entries.push(value.data);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    }
    return entries.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch { throw new Error(storageError); }
}

export function writeGuest(entry: Entry) {
  const old = guestEntries(entry.novelId)[0];
  if ((old?.version ?? 0) !== entry.version - 1) throw new Error("Another tab changed your place. Reload to continue.");
  try { localStorage.setItem(positions + entry.novelId, JSON.stringify(entry)); }
  catch { throw new Error(storageError); }
}

export function forgetGuest(entry: Entry) {
  if (guestEntries(entry.novelId)[0]?.version === entry.version) localStorage.removeItem(positions + entry.novelId);
}

export function saveGuestSettings(settings: Preferences) {
  try { localStorage.setItem(settingsKey, JSON.stringify(settings)); }
  catch { throw new Error(storageError); }
}

export async function loadReader(owner: string | null, novelId?: number): Promise<AccountState> {
  if (!owner) {
    const entries = guestEntries(novelId);
    let settings = defaults;
    try {
      const parsed = preferences.safeParse(JSON.parse(localStorage.getItem(settingsKey) ?? "null"));
      if (parsed.success) settings = parsed.data;
    } catch { /* A corrupt settings value need not discard saved chapters. */ }
    return { entries, settings, settingsVersion: 0 };
  }
  const response = await fetch("/api/reading" + (novelId ? "?novel=" + novelId : ""), {
    headers: { "X-Reader": owner }, cache: "no-store",
  });
  if (!response.ok) throw new Error("Couldn’t retrieve your library. Reload to check your sign-in.");
  return response.json();
}

export async function postReader(owner: string, data: Mutation) {
  const response = await fetch("/api/reading", {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json", "X-Reader": owner },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (result === "conflict") throw new Error("Another device saved a newer version. Reload to continue.");
  if (result === "changed") throw new Error("The chapter has changed. Reopen it to choose a new place.");
  if (!response.ok) throw new Error("Couldn’t save. Check your connection and sign-in, then reload.");
  return result as "saved" | "reread";
}

export function chapterUrl(entry: Entry) {
  return "/novels/" + encodeURIComponent(entry.slug) + "/" + encodeURIComponent(entry.chapterSlug);
}

export async function enrichReadingEntries(entries: ReadingEntry[]): Promise<ReadingEntry[]> {
  const pending = entries.filter(entry => entry.nextChapter === undefined);
  if (!pending.length) return entries;
  const nextByKey = new Map<string, ReadingEntry["nextChapter"]>();
  for (let index = 0; index < pending.length; index += 100) {
    const batch = pending.slice(index, index + 100);
    try {
      const response = await fetch("/api/reading/status", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: batch.map(entry => ({ novelId: entry.novelId, serial: entry.serial })) }),
      });
      if (!response.ok) continue;
      const data = await response.json() as { items?: ReadingStatusItem[] };
      if (!Array.isArray(data.items)) continue;
      for (const item of data.items) {
        if (typeof item?.novelId !== "number" || typeof item.serial !== "number") continue;
        nextByKey.set(`${item.novelId}:${item.serial}`, item.nextChapter ?? null);
      }
    } catch {
      // Keep the status unknown; the reader can still open the saved chapter.
    }
  }
  return entries.map(entry => {
    if (entry.nextChapter !== undefined) return entry;
    const key = `${entry.novelId}:${entry.serial}`;
    return nextByKey.has(key) ? { ...entry, nextChapter: nextByKey.get(key) } : entry;
  });
}
