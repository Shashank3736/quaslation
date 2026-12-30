import { readFile } from "node:fs/promises";
import { localClient } from "./rehearsal.mjs";

// Aggregate counts and approximate body lengths only. Never seed a populated database.
const source = localClient(process.env.V4_SOURCE_URL, true);
try {
  if (process.env.V4_REHEARSAL_MODE !== "1") throw new Error("Set V4_REHEARSAL_MODE=1.");
  await source.connect();
  await source.query("BEGIN");
  const existing = await source.query(`SELECT 1 FROM pg_tables
    WHERE schemaname NOT IN ('pg_catalog','information_schema') LIMIT 1`);
  if (existing.rowCount) throw new Error("Create an empty disposable quaslation_legacy database first.");
  const journal = JSON.parse(await readFile("src/lib/db/meta/_journal.json", "utf8"));
  for (const entry of journal.entries.slice(0, 6)) {
    await source.query(await readFile(`src/lib/db/${entry.tag}.sql`, "utf8"));
  }
  await source.query(await readFile("scripts/migrate/v4/scale.sql", "utf8"));
  await source.query("COMMIT");
  console.log("Created the synthetic legacy source. Run db:rehearse:all against a separate, migrated target.");
} catch (error) {
  await source.query("ROLLBACK").catch(() => {});
  console.error(error.code ? "Synthetic seed failed with code " + error.code : error.message);
  process.exitCode = 1;
} finally {
  await source.end();
}
