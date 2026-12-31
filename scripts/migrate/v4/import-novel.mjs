import { localClient, rehearse, saveReport } from "./rehearsal.mjs";

const id = Number(process.argv[2]);
if (!Number.isSafeInteger(id) || id < 1 || process.argv.length !== 3) {
  throw new Error("Specify one positive source novel ID.");
}
const source = localClient(process.env.V4_SOURCE_URL, true);
const target = localClient(process.env.V4_REHEARSAL_URL);
try {
  await source.connect();
  await target.connect();
  const report = await rehearse(source, target, id);
  await saveReport(report, `novel-${id}`);
  console.table(report.checksums);
  console.log("Review source time zone and cover availability before cutover.");
} catch (error) {
  // PostgreSQL error details can include the failing row or its content.
  console.error(error.code ? `Rehearsal failed with code ${error.code}.` : error.message);
  process.exitCode = 1;
} finally {
  await Promise.all([source.end(), target.end()]);
}
