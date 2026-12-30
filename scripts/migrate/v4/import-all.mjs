import { localClient, rehearse, saveReport } from "./rehearsal.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--verify"))
  throw new Error("Use db:rehearse:all with no arguments or --verify.");
const verifyOnly = args[0] === "--verify";
const source = localClient(process.env.V4_SOURCE_URL, true);
const target = localClient(process.env.V4_REHEARSAL_URL);
const started = performance.now();
try {
  await source.connect();
  await target.connect();
  const report = await rehearse(source, target, "all", false, {
    zone: process.env.V4_LEGACY_ZONE,
    days: Number(process.env.V4_DELAY_DAYS ?? "7"),
    verifyOnly,
  });
  const name = verifyOnly ? "verified" : "imported";
  await saveReport(report, name);
  const elapsedMs = Math.round(performance.now() - started);
  await saveReport({ elapsedMs, finishedAt: new Date().toISOString() }, name + "-timing");
  console.table(report.checksums);
  console.log(`Reconciled ${report.novels.length} novels in ${elapsedMs} ms. See scripts/output/v4/${name}.json.`);
} catch (error) {
  console.error(error.code ? `Full rehearsal failed with code ${error.code}.` : error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([source.end(), target.end()]);
}
