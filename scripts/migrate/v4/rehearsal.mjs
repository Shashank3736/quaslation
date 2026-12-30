import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
import { TABLES } from "../content-tables.mjs";
import { checkBackfills, prepareFullImport } from "./full.mjs";

const tables = [...TABLES, {
  name: "ArchivedComment",
  columns: ["id", "novelId", "authorNumber", "content", "createdAt", "updatedAt", "isHidden", "isEdited"],
}];

// Construct the client from individual fields. Never pass through connection
// options (including host overrides) or fall back to the app's DATABASE_URL.
export function localClient(value, source = false) {
  const url = URL.parse(value);
  const expected = source === "catalog" ? "/quaslation_catalog" : source ? "/quaslation_legacy" : "/quaslation_rehearsal";
  const supabase = !source && url?.port === "54322" && url.pathname === "/postgres";
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.hostname !== "127.0.0.1" || !url.username || !url.port || url.search || url.hash ||
      (!supabase && url.pathname !== expected)) {
    throw new Error(`Expected an explicit local ${source ? "legacy source" : "rehearsal target"} URL. See scripts/migrate/v4/README.md.`);
  }
  return new pg.Client({
    host: "127.0.0.1",
    port: Number(url.port),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionTimeoutMillis: 5000,
  });
}

// Number authors by their first comment in this novel. Only ordinal numbers
// cross the source connection, even when an author's first comment is hidden.
function sourceRows(name, schema, all = false) {
  if (all && name !== "ArchivedComment") return `${schema}."${name}"`;
  switch (name) {
    case "RichText":
      return `${schema}."RichText" WHERE id IN (
        SELECT "richTextId" FROM ${schema}."Novel" WHERE id = $1
        UNION SELECT "richTextId" FROM ${schema}."Chapter" WHERE "novelId" = $1
      )`;
    case "Novel":
      return `${schema}."Novel" WHERE id = $1`;
    case "ArchivedComment":
      return `(
        SELECT id, "novelId", content, "createdAt", "updatedAt", "isHidden", "isEdited",
          dense_rank() OVER (PARTITION BY "novelId" ORDER BY first_id)::integer AS "authorNumber"
        FROM (
          SELECT id, "novelId", content, "createdAt", "updatedAt", "isHidden", "isEdited",
            min(id) OVER (PARTITION BY "novelId", "userId") AS first_id
          FROM ${schema}."Comment" ${all ? "" : 'WHERE "novelId" = $1'}
        ) authors
      ) numbered`;
    default:
      return `${schema}."${name}" WHERE "novelId" = $1`;
  }
}

export function fields(table) {
  return table.columns.map(column => `"${column}"`).join(", ");
}

// Keep timestamps and text in PostgreSQL's own JSON representation. In
// particular, never round-trip timestamp without time zone through JS Date.
export async function scan(client, table, from, params = [], stage) {
  const hash = createHash("sha256");
  let count = 0;
  await client.query(`DECLARE batch NO SCROLL CURSOR FOR
    SELECT row_to_json(r)::text AS line FROM (
      SELECT ${fields(table)} FROM ${from} ORDER BY ${table.order ?? "id"}
    ) r`, params);
  for (;;) {
    const { rows } = await client.query("FETCH 50 FROM batch");
    if (!rows.length) break;
    const lines = rows.map(row => row.line);
    count += lines.length;
    for (const line of lines) hash.update(line).update("\n");
    if (stage) {
      await stage.query(`INSERT INTO pg_temp."${table.name}" (${fields(table)})
        SELECT ${fields(table)} FROM json_populate_recordset(null::public."${table.name}", $1::json)`,
      [`[${lines.join(",")}]`]);
    }
  }
  await client.query("CLOSE batch");
  return { count, sha256: hash.digest("hex") };
}

async function inspectTarget(target) {
  await target.query(`LOCK TABLE public."Profile", public."Comment",
    ${tables.map(t => `public."${t.name}"`).join(", ")} IN SHARE ROW EXCLUSIVE MODE`);
  const { rows: [state] } = await target.query(`SELECT
    EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public."Profile")
      OR EXISTS (SELECT FROM public."Comment") OR to_regclass('public."User"') IS NOT NULL AS accounts,
    (SELECT relrowsecurity FROM pg_class WHERE oid = 'public."ArchivedComment"'::regclass) AS secured,
    ${tables.map(t => `EXISTS (SELECT FROM public."${t.name}")`).join(" OR ")} AS populated`);
  if (state.accounts || !state.secured) {
    throw new Error("Require a clean Auth and profile database with archive RLS enabled.");
  }
  return state.populated;
}

async function baseline(target) {
  const { rows: [novel] } = await target.query(`SELECT id, slug, "publishedAt"::text,
    thumbnail IS NOT NULL AS "hasCoverReference" FROM public."Novel"`);
  const { rows: chapters } = await target.query(`SELECT id, slug, serial, "volumeId", number,
    premium, "publishedAt"::text FROM public."Chapter" ORDER BY serial`);
  const { rows: [comments] } = await target.query(`SELECT
    count(*) FILTER (WHERE NOT "isHidden")::int AS visible,
    count(*) FILTER (WHERE "isHidden")::int AS hidden,
    count(*) FILTER (WHERE "isEdited")::int AS edited FROM public."ArchivedComment"`);
  return { novel, chapters, comments };
}

async function reconcile(source, target, options) {
  await checkBackfills(target, options);
  const { rows: novels } = await target.query(`
    SELECT n.id, n.slug, n.thumbnail IS NOT NULL AS "hasCoverReference",
      (SELECT count(*)::int FROM public."ArchivedComment" WHERE "novelId"=n.id AND "isHidden") AS hidden,
      (SELECT count(*)::int FROM public."Chapter" WHERE "novelId"=n.id AND "publishedAt" IS NULL) AS drafts
    FROM public."Novel" n ORDER BY n.id`);
  for (const book of novels) {
    book.checksums = {};
    for (const table of tables) {
      const from = sourceRows(table.name, "public");
      const to = table.name === "ArchivedComment" ? 'public."ArchivedComment" WHERE "novelId" = $1' : from;
      const [expected, actual] = await Promise.all([
        scan(source, table, from, [book.id]), scan(target, table, to, [book.id]),
      ]);
      if (actual.count !== expected.count || actual.sha256 !== expected.sha256)
        throw new Error(`Novel ${book.id} differs in ${table.name}.`);
      book.checksums[table.name] = actual;
    }
  }
  return { novels, zone: options.zone, delayDays: options.days };
}

export async function rehearse(source, target, novelId, fixture = false, options = {}) {
  const all = novelId === "all";
  if (!all && (!Number.isSafeInteger(novelId) || novelId <= 0)) throw new Error("Invalid novel selection.");
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    await target.query("BEGIN");
    // Fail if a policy would silently omit drafts or moderated comments.
    await source.query("SET LOCAL row_security = off");
    for (const client of [source, target]) {
      await client.query("SET LOCAL TIME ZONE 'UTC'; SET LOCAL DateStyle = 'ISO, YMD'; SET LOCAL lock_timeout = '5s'");
    }
    const replay = await inspectTarget(target);
    if (options.verifyOnly && !replay) throw new Error("Empty restore. Verification cannot import missing data.");
    if (all) await prepareFullImport(target, options);
    const checksums = {};
    for (const table of tables) {
      const { name } = table;
      // Stage only the preserved columns. New v4 fields receive destination defaults.
      if (!replay) await target.query(`CREATE TEMP TABLE "${name}" ON COMMIT DROP AS
        SELECT ${fields(table)} FROM public."${name}" WITH NO DATA`);
      const from = sourceRows(name, fixture ? "pg_temp" : "public", all);
      checksums[name] = await scan(source, table, from, all ? [] : [novelId], replay ? undefined : target);
    }
    if (!checksums.Novel.count || (!all && checksums.Novel.count !== 1)) throw new Error("Source novel missing.");
    for (const table of tables) {
      const { name } = table;
      if (!replay) {
        await target.query(`INSERT INTO public."${name}" (${fields(table)})
          SELECT ${fields(table)} FROM pg_temp."${name}"`);
        if (name !== "ArchivedComment") {
          const { rows: [{ next }] } = await target.query(
            `SELECT coalesce(max(id), 0)::bigint + 1 AS next FROM public."${name}"`);
          // RESTART rolls back with the inserts, unlike setval().
          await target.query(`ALTER SEQUENCE public."${name}_id_seq" RESTART WITH ${next}`);
        }
      }
      const actual = await scan(target, table, `public."${name}"`);
      const expected = checksums[name];
      if (actual.count !== expected.count || actual.sha256 !== expected.sha256) {
        throw new Error(`${name} differs from source. Refusing to overwrite the target.`);
      }
    }
    await target.query("SET CONSTRAINTS ALL IMMEDIATE");
    const report = { checksums, ...await (all ? reconcile(source, target, options) : baseline(target)) };
    await source.query("COMMIT");
    await target.query("COMMIT");
    return report;
  } catch (error) {
    await Promise.all([source.query("ROLLBACK"), target.query("ROLLBACK")]);
    throw error;
  }
}

export async function saveReport(report, name) {
  const dir = "scripts/output/v4";
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/${name}.json`, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
}
