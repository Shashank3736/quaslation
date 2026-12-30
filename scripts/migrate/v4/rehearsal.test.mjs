import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { localClient, rehearse, saveReport } from "./rehearsal.mjs";

test("only explicit local rehearsal databases are allowed", () => {
  for (const url of [
    undefined,
    "postgres://postgres@remote.example:54322/postgres",
    "postgres://postgres@127.0.0.1:5432/postgres",
    "postgres://postgres@127.0.0.1:54322/postgres?host=remote.example",
    "postgres://postgres@127.0.0.1:54322/quaslation_legacy",
  ]) assert.throws(() => localClient(url), /explicit local/);
});

test("legacy novel survives the SQL history and a second import", async t => {
  const source = localClient(process.env.V4_REHEARSAL_URL);
  const target = localClient(process.env.V4_REHEARSAL_URL);
  t.after(() => Promise.all([source.end(), target.end()]));
  await source.connect();
  await target.connect();
  await source.query(await readFile(new URL("fixture.sql", import.meta.url), "utf8"));

  const { rows: migrations } = await target.query(
    "SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY id");
  const { entries } = JSON.parse(await readFile("src/lib/db/meta/_journal.json", "utf8"));
  assert.deepEqual(migrations.map(row => Number(row.created_at)), entries.map(entry => entry.when));

  const run = () => rehearse(source, target, 17, true);
  const { rows: [{ empty }] } = await target.query('SELECT NOT EXISTS (SELECT FROM "Novel") AS empty');
  if (process.env.V4_EXPECT_RESTORE === "1") {
    assert.equal(empty, false, "Restore was empty. Do not repair it by importing the fixture.");
  }
  if (empty) {
    await t.test("a broken volume reference rolls back all content", async () => {
      await source.query('UPDATE pg_temp."Chapter" SET "volumeId" = 99 WHERE id = 86');
      await assert.rejects(run, { code: "23503" });
      const { rowCount } = await target.query('SELECT FROM public."RichText"');
      assert.equal(rowCount, 0);
      await source.query('UPDATE pg_temp."Chapter" SET "volumeId" = 11 WHERE id = 86');
    });
  }

  const report = await run();
  assert.deepEqual(await run(), report);
  assert.deepEqual(report.chapters.map(c => [c.id, c.serial, c.number, c.premium, c.publishedAt]), [
    [80, 40, 1, false, "2024-01-02 12:34:56.789"],
    [72, 41, 2, true, "2024-01-04 01:23:45.123"],
    [86, 42, 1, true, null],
  ]);
  assert.deepEqual(report.comments, { visible: 2, hidden: 1, edited: 1 });
  assert.equal(report.novel.hasCoverReference, true);

  await t.test("imported chapters keep their visibility without invented approvals", async () => {
    const { rows } = await target.query(`
      SELECT c.serial, r.number, r.state, r.live, r.selected, r."authorId",
        r.title = c.title AND r.markdown = t.markdown AS matches, rr."revisionId" AS review
      FROM "Chapter" c JOIN "RichText" t ON t.id=c."richTextId"
      LEFT JOIN "ChapterRevision" r ON r."chapterId"=c.id
      LEFT JOIN "RevisionReview" rr ON rr."revisionId"=r.id ORDER BY c.serial`);
    assert.deepEqual(rows.map(r => [r.serial, r.state, r.live]), [
      [40, "IMPORTED", true], [41, "IMPORTED", true], [42, "DRAFT", false],
    ]);
    assert.ok(rows.every(r => r.matches && r.number === 1 && !r.selected && !r.authorId && !r.review));
    const privacy = await target.query(`SELECT relrowsecurity FROM pg_class
      WHERE oid IN ('public."ChapterRevision"'::regclass, 'public."RevisionReview"'::regclass)`);
    assert.ok(privacy.rows.every(r => r.relrowsecurity));
  });

  await t.test("archive has no client-facing read policies", async () => {
    const { rowCount } = await target.query(`
      SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ArchivedComment'
      AND cmd IN ('ALL', 'SELECT')`);
    assert.equal(rowCount, 0);
  });

  await t.test("archived discussion is anonymous and independent of new accounts", async () => {
    const { rows } = await target.query('SELECT * FROM "ArchivedComment" ORDER BY id');
    assert.deepEqual(rows.map(c => c.authorNumber), [1, 2, 1]);
    assert.deepEqual(rows.filter(c => !c.isHidden).map(c => c.id), [91, 95]);
    assert.equal(rows[2].isEdited, true);
    assert.ok(rows.every(row => !("userId" in row)));
    assert.doesNotMatch(JSON.stringify({ report, rows }), /user_legacy/);

    await target.query("BEGIN");
    try {
      const id = "00000000-0000-4000-8000-000000000042";
      await target.query("INSERT INTO auth.users (id, email) VALUES ($1, 'reader@example.invalid')", [id]);
      const profile = async () => (await target.query('SELECT role, email FROM "Profile" WHERE id = $1', [id])).rows;
      assert.deepEqual(await profile(), [{ role: "MEMBER", email: "reader@example.invalid" }]);
      await target.query("UPDATE auth.users SET email = 'updated@example.invalid' WHERE id = $1", [id]);
      assert.equal((await profile())[0].email, "updated@example.invalid");
      await target.query("DELETE FROM auth.users WHERE id = $1", [id]);
      assert.deepEqual(await profile(), []);
      assert.deepEqual((await target.query('SELECT * FROM "ArchivedComment" ORDER BY id')).rows, rows);
    } finally {
      await target.query("ROLLBACK");
    }
  });

  await t.test("changed snapshots cannot replace existing content", async () => {
    await source.query('UPDATE pg_temp."Comment" SET "isHidden" = false WHERE id = 92');
    await assert.rejects(run, /ArchivedComment differs/);
    await source.query('UPDATE pg_temp."Comment" SET "isHidden" = true WHERE id = 92');
    assert.deepEqual(await run(), report);
  });

  await t.test("new drafts receive free IDs", async () => {
    await target.query("BEGIN");
    try {
      const { rows: [draft] } = await target.query(`
        WITH body AS (
          INSERT INTO "RichText" (text, html, markdown) VALUES ('', '', '') RETURNING id
        )
        INSERT INTO "Chapter" ("novelId", "volumeId", "richTextId", serial, number, slug, title)
        SELECT 17, 11, id, 43, 2, 'draft-43', 'Next draft' FROM body RETURNING id, "richTextId"`);
      assert.ok(draft.id > 86 && draft.richTextId > 34);
    } finally {
      await target.query("ROLLBACK");
    }
  });
  await saveReport(report, "fixture");
});
