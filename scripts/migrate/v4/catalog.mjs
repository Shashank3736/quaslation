import { fields, localClient, saveReport, scan } from "./rehearsal.mjs";
import { checkHistory } from "./full.mjs";

// Only v4 editorial fields cross this boundary. Never copy a staff identity.
const metadata = ["originalTitle", "alternateTitles", "originalLanguage", "workType", "releaseYear",
  "originalStatus", "translationStatus", "totalChapterCount"];
const tables = [
  { name: "Novel", columns: ["id", "slug", ...metadata] },
  { name: "CatalogTerm", columns: ["id", "kind", "label", "slug", "createdAt"] },
  { name: "NovelTerm", columns: ["novelId", "termId", "createdAt"], order: '"novelId", "termId"' },
  { name: "NovelCredit", columns: ["id", "novelId", "name", "role", "sortOrder"] },
  { name: "NovelSource", columns: ["id", "novelId", "label", "url", "sortOrder"] },
  { name: "StaffPick", columns: ["novelId", "note", "displayOrder", "createdAt", "updatedAt"], order: '"novelId"' },
];
const source = localClient(process.env.V4_CATALOG_URL, "catalog");
const target = localClient(process.env.V4_REHEARSAL_URL);
const checksums = {};
try {
  await source.connect();
  await target.connect();
  await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await target.query("BEGIN");
  for (const client of [source, target]) {
    await client.query("SET LOCAL TIME ZONE 'UTC'; SET LOCAL row_security = off; SET LOCAL lock_timeout = '5s'");
    await checkHistory(client);
  }
  await target.query(`LOCK TABLE ${tables.map(t => `public."${t.name}"`).join(", ")} IN SHARE ROW EXCLUSIVE MODE`);
  const { rowCount } = await target.query(`SELECT 1 WHERE EXISTS (SELECT FROM auth.users)
    OR EXISTS (SELECT FROM public."Profile") OR EXISTS (SELECT FROM public."Novel" WHERE
      "originalTitle" IS NOT NULL OR cardinality("alternateTitles") > 0 OR "originalLanguage" IS NOT NULL
      OR "workType" IS NOT NULL OR "releaseYear" IS NOT NULL OR "totalChapterCount" IS NOT NULL
      OR "originalStatus" <> 'UNKNOWN' OR "translationStatus" <> 'UNKNOWN')
    OR ${tables.slice(1).map(t => `EXISTS (SELECT FROM public."${t.name}")`).join(" OR ")}`);
  if (rowCount) throw new Error("Use a fresh import before creating accounts or enriching the catalog.");
  for (const table of tables) {
    const name = `public."${table.name}"`;
    const stage = `pg_temp."${table.name}"`;
    await target.query(`CREATE TEMP TABLE "${table.name}" ON COMMIT DROP AS
      SELECT ${fields(table)} FROM ${name} WITH NO DATA`);
    const expected = await scan(source, table, name, [], target);
    let from = name;
    if (table.name === "Novel") {
      const updated = await target.query(`UPDATE ${name} n SET
        ${metadata.map(key => `"${key}" = s."${key}"`).join(", ")}
        FROM ${stage} s WHERE n.id=s.id AND n.slug=s.slug`);
      if (!expected.count || updated.rowCount !== expected.count)
        throw new Error("Review deleted novels and changed slugs before applying catalog metadata.");
      from += ` WHERE id IN (SELECT id FROM ${stage})`;
    } else {
      await target.query(`INSERT INTO ${name} (${fields(table)}) SELECT ${fields(table)} FROM ${stage}`);
      if (table.columns.includes("id")) {
        const { rows: [{ next }] } = await target.query(`SELECT coalesce(max(id),0)::bigint+1 AS next FROM ${name}`);
        await target.query(`ALTER SEQUENCE public."${table.name}_id_seq" RESTART WITH ${next}`);
      }
    }
    const actual = await scan(target, table, from);
    if (actual.sha256 !== expected.sha256 || actual.count !== expected.count)
      throw new Error(`Catalog mismatch in ${table.name}.`);
    checksums[table.name] = actual;
  }
  await source.query("COMMIT");
  await target.query("COMMIT");
  await saveReport(checksums, "catalog");
  console.table(checksums);
} catch (error) {
  await Promise.allSettled([source.query("ROLLBACK"), target.query("ROLLBACK")]);
  console.error(error.code ? "Catalog copy failed with code " + error.code : error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([source.end(), target.end()]);
}
