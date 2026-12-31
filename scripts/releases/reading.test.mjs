import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { passages } from "../../src/lib/passages.ts";
import { chapterProgressPercent, defaults, isEarlier, resolvePassage } from "../../src/lib/reading.ts";
import { localClient } from "../migrate/v4/rehearsal.mjs";

test("unchanged text survives layout and preceding edits, ambiguous or deleted text starts over", () => {
  const old = passages("<p>First</p><p>The <em>same</em> passage.</p>");
  const point = { revisionId: 1, paragraph: 1, anchor: old.anchors[1] };
  assert.equal(resolvePassage(old.anchors, point, 1), 1);
  const revised = passages("<p>Opening</p><p>First</p><p>The same   passage.</p>");
  assert.equal(resolvePassage(revised.anchors, point, 2), 2);
  assert.equal(resolvePassage(passages("<p>New</p>").anchors, point, 2), -1);
  const repeated = passages("<p>The same passage.</p><p>The same passage.</p>");
  assert.equal(resolvePassage(repeated.anchors, point, 2), -1);
  assert.equal(resolvePassage(revised.anchors, { ...point, anchor: repeated.anchors[1] }, 3), -1);
});

test("visible chapter ends count as complete when the document cannot scroll further", () => {
  const short = { top: 250, bottom: 450, height: 200 };
  assert.equal(chapterProgressPercent(short, 150, 800, 0), 100);
  assert.equal(chapterProgressPercent(short, 150, 800, 500), 0);
  const long = { top: -500, bottom: 800, height: 1300 };
  assert.equal(chapterProgressPercent(long, 150, 800, 0.5), 100);
  assert.equal(chapterProgressPercent(long, 150, 800, 120), 50);
  assert.equal(chapterProgressPercent(long, 150, 700, 0), 50);
  assert.equal(chapterProgressPercent(short, 460, 800, 500), 100);
});

test("restoring the first line of a completed paragraph counts as rereading", () => {
  const saved = { chapterId: 7, serial: 2, revisionId: 4, paragraph: 0, percent: 100 };
  const restored = { ...saved, percent: 0 };
  assert.equal(isEarlier(saved, 2, restored), true);
  assert.equal(isEarlier(saved, 2, saved), false);
  assert.equal(isEarlier(restored, 2, saved), false);
  assert.equal(isEarlier(saved, 2, { ...restored, revisionId: 5 }), false);
  assert.equal(isEarlier(saved, 2, { ...restored, paragraph: 1 }), false);
});

test("private library, imports, stale devices, revisions and rereading", async t => {
  const client = localClient(process.env.V4_REHEARSAL_URL);
  await client.connect();
  process.env.POSTGRES_URL = process.env.V4_REHEARSAL_URL;
  const { dbClient } = await import("../../src/lib/db/index.ts");
  const { readAccount, updateReader } = await import("../../src/lib/db/reading.ts");
  const owner = randomUUID(), other = randomUUID();
  t.after(async () => {
    try { await client.query("DELETE FROM auth.users WHERE id=ANY($1)", [[owner, other]]); }
    finally { await dbClient.end(); await client.end(); }
  });
  for (const id of [owner, other]) await client.query("INSERT INTO auth.users(id,email) VALUES ($1,$2)", [id, id + "@example.invalid"]);
  const { rows } = await client.query(`SELECT c.id AS "chapterId", c."novelId", r.id AS "revisionId", t.html
    FROM "Chapter" c JOIN "ChapterRevision" r ON r."chapterId"=c.id AND r.live
    JOIN "RichText" t ON t.id=c."richTextId" WHERE c."novelId"=17 ORDER BY c.serial`);
  const [earlier, later] = rows.map(({ html, ...ids }) => ({
    ...ids, paragraph: 0, anchor: passages(html).anchors[0], percent: 15,
  }));
  const save = (point, version, intent = "read") => updateReader(owner, { kind: "progress", point, version, intent });
  assert.equal(await save(later, 0, "import"), "saved");
  assert.equal(await save(earlier, 1, "import"), "conflict");
  assert.equal(await save(earlier, 1), "reread");
  assert.equal((await readAccount(owner)).entries[0].chapterId, later.chapterId);
  assert.equal(await save(earlier, 1, "replace"), "saved");
  assert.equal(await save(later, 1), "conflict");
  assert.equal(await save({ ...later, chapterId: 86 }, 2), "changed");
  assert.equal(await save({ ...later, revisionId: earlier.revisionId }, 2), "changed");
  assert.equal(await save({ ...later, novelId: 99999 }, 0), "changed");
  assert.equal(await save(later, 2, "replaceImport"), "saved");
  const simultaneous = await Promise.all([save(later, 3), save(later, 3)]);
  assert.deepEqual(simultaneous.sort(), ["conflict", "saved"]);
  assert.equal(await save({ ...later, percent: 100 }, 4), "saved");
  assert.equal(await save({ ...later, percent: 0 }, 5), "reread");
  assert.equal((await readAccount(owner)).entries[0].percent, 100);
  assert.equal(await save(later, 5, "replace"), "saved");
  assert.equal((await readAccount(owner)).entries[0].percent, later.percent);
  const settings = { kind: "settings", settings: { ...defaults, size: 30 }, version: 0 };
  assert.equal(await updateReader(owner, settings), "saved");
  assert.equal(await updateReader(owner, settings), "conflict");
  assert.equal((await readAccount(owner)).settings.size, 30);
  assert.deepEqual(await readAccount(other), { settings: defaults, settingsVersion: 0, entries: [] });
  const activity = await client.query('SELECT * FROM "ReadingActivity" WHERE "profileId"=$1', [owner]);
  assert.equal(activity.rowCount, 2);
});
