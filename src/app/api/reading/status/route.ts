import { and, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { chapter } from "@/lib/db/schema";
import type { ReadingStatusItem } from "@/lib/reading";

const headers = { "Cache-Control": "private, no-store" };

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Invalid request." }, 403);
  }
  const body = await request.json().catch(() => null) as { items?: unknown } | null;
  if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 200) {
    return reply({ error: "Invalid items." }, 400);
  }

  const items: Array<{ novelId: number; serial: number }> = [];
  const seen = new Set<string>();
  for (const value of body.items) {
    if (!value || typeof value !== "object") return reply({ error: "Invalid items." }, 400);
    const { novelId, serial } = value as { novelId?: unknown; serial?: unknown };
    if (typeof novelId !== "number" || !Number.isSafeInteger(novelId) || novelId < 1 || novelId > 2147483647 ||
      typeof serial !== "number" || !Number.isSafeInteger(serial) || Math.abs(serial) > 2147483647) {
      return reply({ error: "Invalid items." }, 400);
    }
    const key = `${novelId}:${serial}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ novelId, serial });
  }

  const novelIds = Array.from(new Set(items.map(item => item.novelId)));
  const published = await db.select({
    novelId: chapter.novelId,
    serial: chapter.serial,
    slug: chapter.slug,
    title: chapter.title,
    number: chapter.number,
  }).from(chapter)
    .where(and(inArray(chapter.novelId, novelIds), isNotNull(chapter.publishedAt)))
    .orderBy(chapter.novelId, chapter.serial);

  const byNovel = new Map<number, typeof published>();
  for (const row of published) {
    const list = byNovel.get(row.novelId);
    if (list) list.push(row);
    else byNovel.set(row.novelId, [row]);
  }

  const result: ReadingStatusItem[] = items.map(item => {
    const next = byNovel.get(item.novelId)?.find(row => row.serial > item.serial);
    return {
      ...item,
      nextChapter: next ? { slug: next.slug, title: next.title, number: next.number } : null,
    };
  });
  return reply({ items: result });
}
