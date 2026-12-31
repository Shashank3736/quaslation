import "server-only";
import RSS from "rss";
import { SITE_LOGO } from "@/lib/brand.mjs";
import { publicFeed } from "@/lib/db/query";

export async function renderFeed(req: Request, novelSlug?: string) {
  const url = new URL(req.url);
  const chapters = await publicFeed(novelSlug);
  const feed = new RSS({
    title: "Quaslation", description: "Public chapter releases",
    site_url: url.origin, feed_url: url.href, image_url: `${url.origin}${SITE_LOGO}`,
    categories: [...new Set(chapters.map(row => row.novelSlug))],
  });
  for (const row of chapters) {
    feed.item({
      title: `${row.novel} ${row.volume > 0 ? `Volume ${row.volume} ` : ""}Chapter ${row.number}`,
      description: row.description,
      url: `${url.origin}/novels/${row.novelSlug}/${row.slug}`,
      guid: row.slug, date: new Date(row.publicAt!), categories: [row.novelSlug],
    });
  }
  return new Response(feed.xml({ indent: true }), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
