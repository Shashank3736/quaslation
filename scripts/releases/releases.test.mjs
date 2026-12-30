import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { localClient } from "../migrate/v4/rehearsal.mjs";

test("ordered release, crash recovery and seven-day unlock", async t => {
  const client = localClient(process.env.V4_REHEARSAL_URL);
  await client.connect();
  process.env.POSTGRES_URL = process.env.V4_REHEARSAL_URL;
  const { dbClient } = await import("../../src/lib/db/index.ts");
  const revisions = await import("../../src/lib/db/revisions.ts");
  const { releaseRevision, scheduleRevision, runDueReleases, releaseStatus, unlockChapter } = await import("../../src/lib/db/releases.ts");
  const { refreshPending, sendPendingDiscord } = await import("../../src/lib/db/deliveries.ts");
  const sql = async (query, values) => (await client.query(query, values)).rows;
  const admin = randomUUID(), reader = randomUUID(), bodies = [], novels = [];
  const day = 86400000;
  t.after(async () => {
    try {
      await sql('DELETE FROM "RevisionReview" WHERE "revisionId" IN (SELECT r.id FROM "ChapterRevision" r JOIN "Chapter" c ON r."chapterId"=c.id WHERE c."novelId"=ANY($1))', [novels]);
      await sql('DELETE FROM "ChapterRevision" WHERE "chapterId" IN (SELECT id FROM "Chapter" WHERE "novelId"=ANY($1))', [novels]);
      for (const table of ["Chapter", "Volume"]) await sql(`DELETE FROM "${table}" WHERE "novelId"=ANY($1)`, [novels]);
      await sql('DELETE FROM "Novel" WHERE id=ANY($1)', [novels]);
      await sql('DELETE FROM "RichText" WHERE id=ANY($1)', [bodies]);
      await sql("DELETE FROM auth.users WHERE id=ANY($1)", [[admin, reader]]);
    } finally {
      await dbClient.end();
      await client.end();
    }
  });

  for (const id of [admin, reader]) await sql("INSERT INTO auth.users (id,email) VALUES ($1,$2)", [id, id + "@example.invalid"]);
  await sql(`UPDATE "Profile" SET role='ADMIN' WHERE id=$1`, [admin]);
  async function body() {
    const [{ id }] = await sql(`INSERT INTO "RichText" (text, html, markdown) VALUES ('seed','seed','seed') RETURNING id`);
    bodies.push(id);
    return id;
  }
  async function fixture() {
    const [{ id: novelId }] = await sql('INSERT INTO "Novel" (slug,title,"richTextId") VALUES ($1,$1,$2) RETURNING id', [randomUUID(), await body()]);
    novels.push(novelId);
    const [{ id: volume }] = await sql('INSERT INTO "Volume" ("novelId",number) VALUES ($1,1) RETURNING id', [novelId]);
    return async (serial, age = null, gated = false) => {
      const [{ id: chapterId }] = await sql(`INSERT INTO "Chapter" ("novelId","volumeId","richTextId",serial,number,slug,title,"publishedAt",premium)
        VALUES ($1,$2,$3,$4::integer,$4::integer,$5,'Fixture', (now() AT TIME ZONE 'UTC') - $6 * interval '24 hours',$7) RETURNING id`,
        [novelId, volume, await body(), serial, randomUUID(), age, gated]);
      return { novelId, chapterId };
    };
  }
  const add = await fixture();
  const targets = [];
  for (const serial of [42,43,44,45]) targets.push(await add(serial));
  const { novelId } = targets[0];
  await sql('INSERT INTO "NovelFollow" ("profileId","novelId") VALUES ($1,$2)', [reader, novelId]);
  const snap = row => ({ revisionId: row.id, version: row.version });
  async function approve(target) {
    const { history } = await revisions.revisionWorkspace(admin, target.chapterId, novelId);
    const saved = await revisions.saveRevision(admin, target, snap(history[0]),
      { title: "Updated", markdown: "approved text", sourceRef: null }, true);
    await revisions.reviewRevision(admin, target, snap(saved), true, "");
    await revisions.selectRevision(admin, target, snap(saved), history.find(row => row.selected)?.id ?? null);
    return snap(saved);
  }
  const choices = [];
  for (const target of targets) choices.push(await approve(target));
  const now = Date.now(), past = new Date(now - day), future = new Date(now + 10 * day);
  const schedule = (i, date) => scheduleRevision(admin, targets[i], choices[i], date, 7);
  const events = () => sql(`SELECT c.serial, e.kind FROM "ReleaseEvent" e JOIN "Chapter" c ON e."chapterId"=c.id WHERE c."novelId"=$1 ORDER BY e.id`, [novelId]);
  const timings = () => sql(`SELECT r.* FROM "ChapterRelease" r JOIN "Chapter" c ON r."chapterId"=c.id WHERE c."novelId"=$1 ORDER BY c.serial`, [novelId]);
  const idle = { released: 0, unlocked: 0, failed: 0 };
  await assert.rejects(scheduleRevision(reader, targets[0], choices[0], past, 7));
  await assert.rejects(scheduleRevision(admin, targets[0], choices[1], past, 7));
  await schedule(1, past);
  await schedule(2, past);
  await schedule(3, future);
  await assert.rejects(releaseRevision(admin, targets[1], choices[1]), /42/);
  assert.match((await releaseStatus(novelId)).reason, /42/);
  assert.deepEqual(await runDueReleases(), idle);
  await schedule(0, past);
  assert.equal((await releaseStatus(novelId)).serial, 45);
  const race = await Promise.all([runDueReleases(), runDueReleases()]);
  assert.deepEqual(race.map(r => r.released).sort(), [0,3]);
  // Simulate the worker exiting after commit and before any delivery.
  for (let i = 0; i < 2; i++) assert.deepEqual(await runDueReleases(), idle);
  const expected = kind => [42,43,44].map(serial => ({ serial, kind }));
  assert.deepEqual(await events(), expected("MEMBERS"));
  const rows = await timings();
  assert.equal(rows[3].releasedAt, null);
  assert.deepEqual(rows[3].scheduledAt, future);
  assert.equal((await sql('SELECT id FROM "Notification" WHERE "profileId"=$1', [reader])).length, 1);
  const deadline = +rows[0].publicAt;
  assert.equal(deadline - +rows[0].releasedAt, 7 * day);
  assert.deepEqual(rows[0].scheduledAt, past);
  assert.equal(await refreshPending(() => { throw new Error("offline"); }, novelId), 0);
  assert.equal(await refreshPending((_, slugs) => assert.equal(slugs.length, 4), novelId, new Date(now + 60000)), 3);
  await releaseRevision(admin, targets[0], await approve(targets[0]));
  const [corrected] = await timings();
  assert.ok(corrected.revisedAt);
  assert.deepEqual(corrected.releasedAt, rows[0].releasedAt);
  assert.equal(+corrected.publicAt, deadline);
  assert.deepEqual(await runDueReleases(new Date(deadline - 1)), idle);
  assert.deepEqual(await runDueReleases(new Date(deadline)), { ...idle, unlocked: 3 });
  assert.deepEqual(await runDueReleases(new Date(deadline)), idle);
  assert.deepEqual(await events(), [...expected("MEMBERS"), { serial: 42, kind: "CORRECTION" }, ...expected("PUBLIC")]);
  const attempts = [];
  const request = async (_, init) => {
    const title = JSON.parse(init.body).embeds[0].title;
    const serial = Number(title.split(" ").at(-1));
    attempts.push(serial);
    if (serial === 43) throw new Error("lost response");
    return attempts.length === 3 ? new Response("", { status: 429 }) : Response.json({ id: String(serial) });
  };
  const send = offset => sendPendingDiscord(new Date(deadline + offset), request, "https://example.invalid/test");
  assert.equal(await send(0), 1);
  assert.equal(await send(60000), 1);
  assert.equal(await send(120000), 0);
  assert.deepEqual(attempts, [42,43,44,44]);
  const receipts = await sql(`SELECT status, attempts, "confirmedAt" IS NOT NULL AS confirmed FROM "NotificationDelivery" d
    JOIN "ReleaseEvent" e ON d."eventId"=e.id JOIN "Chapter" c ON c.id=e."chapterId"
    WHERE c."novelId"=$1 AND d.channel='DISCORD' ORDER BY c.serial`, [novelId]);
  assert.deepEqual(receipts, [
    { status: "CONFIRMED", attempts: 1, confirmed: true },
    { status: "UNCERTAIN", attempts: 1, confirmed: false },
    { status: "CONFIRMED", attempts: 2, confirmed: true },
  ]);
  assert.deepEqual((await timings()).map(row => +row.unlockedAt), [deadline,deadline,deadline,0]);
  // Admin override and immediate public access use the same audience event path.
  await schedule(3, null);
  assert.equal((await timings()).length, 3);
  await releaseRevision(admin, targets[3], choices[3], 7);
  await assert.rejects(unlockChapter(reader, targets[3]));
  assert.equal(await unlockChapter(admin, targets[3]), true);
  assert.equal(await unlockChapter(admin, targets[3]), false);
  const next = await add(46);
  await releaseRevision(admin, next, await approve(next), 0);
  const immediate = (await timings()).at(-1);
  assert.deepEqual(immediate.publicAt, immediate.releasedAt);
  assert.deepEqual(immediate.unlockedAt, immediate.releasedAt);
  assert.deepEqual((await events()).slice(-4), [
    { serial: 45, kind: "MEMBERS" }, { serial: 45, kind: "PUBLIC" },
    { serial: 46, kind: "MEMBERS" }, { serial: 46, kind: "PUBLIC" },
  ]);
  // Losing the worker after claiming a remote send requires human reconciliation.
  await sql(`UPDATE "NotificationDelivery" SET status='SENDING', "nextAttempt"=now()-interval '1 minute'
    WHERE channel='DISCORD' AND "eventId" IN
    (SELECT id FROM "ReleaseEvent" WHERE "chapterId"=$1)`, [next.chapterId]);
  assert.equal(await send(180000), 1);
  assert.deepEqual(attempts, [42,43,44,44,45]);
  assert.equal((await sql(`SELECT status FROM "NotificationDelivery" d JOIN "ReleaseEvent" e ON e.id=d."eventId"
    WHERE e."chapterId"=$1 AND d.channel='DISCORD'`, [next.chapterId]))[0].status, "UNCERTAIN");

  const legacy = await fixture();
  await legacy(1, 1);
  await legacy(2, 10, true);
  await legacy(3, 5, true);
  const imported = await sql(`SELECT r.* FROM "ChapterRelease" r JOIN "Chapter" c ON r."chapterId"=c.id WHERE c."novelId"=$1 ORDER BY c.serial`, [novels[1]]);
  assert.deepEqual(imported.map(r => Boolean(r.unlockedAt)), [true,true,false]);
  assert.equal(+imported[2].publicAt - +imported[2].releasedAt, 7 * day);
  assert.ok(Math.abs(+imported[2].publicAt - Date.now() - 2 * day) < 5000);
  assert.deepEqual(await sql('SELECT id FROM "ReleaseEvent" WHERE "chapterId"=ANY($1)', [imported.map(r => r.chapterId)]), []);
});
