import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// Refuse a schema push or an edited migration history. Trigger-based backfills
// are part of the data contract, including on a data-only restore.
export async function checkHistory(target) {
  const { entries } = JSON.parse(await readFile("src/lib/db/meta/_journal.json", "utf8"));
  const { rows } = await target.query("SELECT created_at, hash FROM drizzle.__drizzle_migrations ORDER BY id");
  if (rows.length !== entries.length) throw new Error("Apply the complete migration history first.");
  for (const [index, entry] of entries.entries()) {
    const sql = await readFile(`src/lib/db/${entry.tag}.sql`);
    if (Number(rows[index].created_at) !== entry.when ||
        rows[index].hash !== createHash("sha256").update(sql).digest("hex"))
      throw new Error(`Migration mismatch at ${entry.tag}.`);
  }
}

export async function prepareFullImport(target, { zone, days }) {
  await checkHistory(target);
  if (!zone || !Number.isInteger(days) || days < 0 || days > 3650)
    throw new Error("Supply a confirmed legacy zone and a delay of 0–3650 days.");
  const result = await target.query(`SELECT set_config('quaslation.legacy_zone', name, true),
      set_config('quaslation.delay_days', $2, true) FROM pg_timezone_names WHERE name = $1`,
    [zone, String(days)]);
  if (!result.rowCount) throw new Error("Unknown legacy time zone.");
  const { rowCount } = await target.query(`SELECT FROM pg_policies
    WHERE schemaname='public' AND tablename IN ('ArchivedComment','ChapterRevision','ChapterRelease')`);
  if (rowCount) throw new Error("Unexpected client access policy on protected data.");
}

export async function checkBackfills(target, { zone, days }) {
  const { rows: [issues] } = await target.query(`
    WITH ordered AS (
      SELECT c.*, lag(serial) OVER (PARTITION BY "novelId" ORDER BY serial) AS prev,
        bool_or("publishedAt" IS NULL) OVER (PARTITION BY "novelId" ORDER BY serial) AS gap
      FROM public."Chapter" c
    )
    SELECT
      count(*) FILTER (WHERE c.serial <> c.prev + 1 OR v."novelId" <> c."novelId"
        OR (c.gap AND c."publishedAt" IS NOT NULL)) AS ordering,
      count(*) FILTER (WHERE r.id IS NULL OR r.title <> c.title OR r.markdown <> t.markdown
        OR r.live <> (c."publishedAt" IS NOT NULL) OR r.selected OR r."authorId" IS NOT NULL
        OR r.state::text <> CASE WHEN c."publishedAt" IS NULL THEN 'DRAFT' ELSE 'IMPORTED' END
        OR EXISTS (SELECT FROM public."ChapterRevision" extra WHERE extra."chapterId"=c.id AND extra.number<>1)) AS revisions,
      count(*) FILTER (WHERE (c."publishedAt" IS NULL AND d."chapterId" IS NOT NULL)
        OR (c."publishedAt" IS NOT NULL AND (
          d.historical IS NOT TRUE OR d."scheduledAt" IS NOT NULL
          OR d."releasedAt" IS DISTINCT FROM (c."publishedAt" AT TIME ZONE $1)
          OR d."delayDays" <> CASE WHEN c.premium THEN $2::int ELSE 0 END
          OR d."publicAt" IS DISTINCT FROM d."releasedAt" + d."delayDays" * interval '24 hours'
          OR (d."unlockedAt" IS NOT NULL AND d."unlockedAt" <> d."publicAt")
          OR (d."publicAt" <= now() AND d."unlockedAt" IS NULL)
        ))) AS releases,
      (SELECT count(*) FROM public."ReleaseEvent") + (SELECT count(*) FROM public."Notification")
        + (SELECT count(*) FROM public."NotificationDelivery") AS alerts
    FROM ordered c JOIN public."Volume" v ON v.id=c."volumeId"
    JOIN public."RichText" t ON t.id=c."richTextId"
    LEFT JOIN public."ChapterRevision" r ON r."chapterId"=c.id AND r.number=1
    LEFT JOIN public."ChapterRelease" d ON d."chapterId"=c.id`, [zone, days]);
  if (Object.values(issues).some(value => Number(value) !== 0))
    throw new Error("Resolve import discrepancies before proceeding. " + JSON.stringify(issues));
}
