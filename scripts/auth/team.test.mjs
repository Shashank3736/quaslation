import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { localClient } from "../migrate/v4/rehearsal.mjs";
import { getSafeRedirectPath } from "../../src/lib/auth/redirect.ts";
import { credentialSettingError, resolveProviderCredential } from "../../src/lib/provider-credentials.mjs";

test("provider settings and stored rows cannot route Gemini credentials to other adapters", () => {
  const unreadable = new Proxy({}, { get() { assert.fail("Invalid setting looked up a secret"); } });
  for (const kind of ["CUSTOM", "OPENAI_COMPATIBLE", "GRADIO"]) {
    for (const name of ["GEMINI_API_KEY", "DIRECT_URL", "TRANSLATION_PROVIDER_"]) {
      assert.ok(credentialSettingError(kind, name));
      const result = resolveProviderCredential(kind, name, unreadable);
      assert.ok(result.error);
      assert.equal(result.secret, undefined);
    }
    assert.deepEqual(resolveProviderCredential(kind, null, unreadable), { error: null, secret: undefined });
  }
  const env = { GEMINI_API_KEY: "gemini", TRANSLATION_PROVIDER_CHAT: "chat", TRANSLATION_PROVIDER_SPACE: "hf_test" };
  assert.equal(resolveProviderCredential("GEMINI", "GEMINI_API_KEY", env).secret, "gemini");
  assert.ok(resolveProviderCredential("GEMINI", "TRANSLATION_PROVIDER_CHAT", unreadable).error);
  assert.ok(resolveProviderCredential("GEMINI", null, unreadable).error);
  for (const kind of ["CUSTOM", "OPENAI_COMPATIBLE"]) {
    assert.equal(resolveProviderCredential(kind, "TRANSLATION_PROVIDER_CHAT", env).secret, "chat");
  }
  assert.ok(resolveProviderCredential("GRADIO", "TRANSLATION_PROVIDER_CHAT", env).error);
  assert.equal(resolveProviderCredential("GRADIO", "TRANSLATION_PROVIDER_SPACE", env).secret, "hf_test");
});

test("callback redirects keep local paths and reject origin changes and loops", () => {
  for (const path of ["/contribute/17/86", "/user-profile", "/auth/reset-password"]) {
    assert.equal(getSafeRedirectPath(path), path);
  }
  for (const path of ["https://example.org", "//example.org", "/\\example.org", "/\n/example.org",
    "/auth/callback", "/auth/sign-in?next=/", "/auth/sign-up", ["//example.org"]]) {
    assert.equal(getSafeRedirectPath(path), "/");
  }
});

test("team grants and draft access", async t => {
  const client = localClient(process.env.V4_REHEARSAL_URL);
  await client.connect();
  process.env.POSTGRES_URL = process.env.V4_REHEARSAL_URL;
  const { dbClient } = await import("../../src/lib/db/index.ts");
  const { releaseRevision, positionError } = await import("../../src/lib/db/releases.ts");
  const revisions = await import("../../src/lib/db/revisions.ts");
  const team = await import("../../src/lib/db/team.ts");
  const { hasWorkspace, workspaceFor } = await import("../../src/lib/auth/workspaces.ts");
  const sql = async (text, args) => (await client.query(text, args)).rows;
  const admin = randomUUID(), member = randomUUID(), other = randomUUID();
  const email = member + "@example.invalid", second = other + "@example.invalid";
  const ids = [admin, member, other];
  const novels = [], bodies = [];

  t.after(async () => {
    try {
      await sql('DELETE FROM "RevisionReview" WHERE "revisionId" IN (SELECT r.id FROM "ChapterRevision" r JOIN "Chapter" c ON r."chapterId"=c.id WHERE c."novelId" = ANY($1))', [novels]);
      await sql('DELETE FROM "ChapterRevision" WHERE "chapterId" IN (SELECT id FROM "Chapter" WHERE "novelId" = ANY($1))', [novels]);
      await sql('DELETE FROM "NovelAssignment" WHERE "profileId" = ANY($1)', [ids]);
      await sql('DELETE FROM "TeamInvite" WHERE "invitedBy" = $1', [admin]);
      for (const table of ["Chapter", "Volume"]) await sql(`DELETE FROM "${table}" WHERE "novelId" = ANY($1)`, [novels]);
      await sql('DELETE FROM "Novel" WHERE id = ANY($1)', [novels]);
      await sql('DELETE FROM "RichText" WHERE id = ANY($1)', [bodies]);
      await sql("DELETE FROM auth.users WHERE id = ANY($1)", [ids]);
    } finally {
      await dbClient.end();
      await client.end();
    }
  });
  const body = async () => {
    const [{ id }] = await sql(`INSERT INTO "RichText" (text, html, markdown) VALUES ('original', 'original', 'original') RETURNING id`);
    bodies.push(id);
    return id;
  };
  const addChapter = async (novel, serial = 1) => {
    const [{ id: volume }] = await sql('INSERT INTO "Volume" ("novelId", number) VALUES ($1, $2) RETURNING id', [novel, serial]);
    const [{ id }] = await sql(`INSERT INTO "Chapter" ("novelId","volumeId","richTextId",serial,number,slug,title)
      VALUES ($1,$2,$3,$4,1,$5,'Fixture') RETURNING id`, [novel, volume, await body(), serial, randomUUID()]);
    return id;
  };
  for (let i = 0; i < 3; i++) {
    const [{ id }] = await sql('INSERT INTO "Novel" (slug,title,"richTextId") VALUES ($1,$1,$2) RETURNING id', [randomUUID(), await body()]);
    novels.push(id);
  }
  const [a,b,c] = novels;
  const ca = await addChapter(a), cb = await addChapter(b), cc = await addChapter(c);
  const addUser = (id, email) => sql(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,'{"role":"ADMIN"}')`, [id,email]);
  await addUser(admin, email);
  await sql(`UPDATE "Profile" SET role='ADMIN' WHERE id=$1`, [admin]);
  await sql("DELETE FROM auth.users WHERE id=$1", [admin]);
  await addUser(member, email);
  await addUser(admin, admin + "@example.invalid");
  await addUser(other, second);
  await sql(`UPDATE "Profile" SET role='ADMIN' WHERE id=$1`, [admin]);
  const issue = (role, novelId, recipient = email) => team.createInvite(admin, { role, novelId, email: recipient });
  const accept = id => team.acceptInvite(id, member, email);

  await t.test("returning email and user metadata confer no privileges", async () => {
    assert.equal((await sql('SELECT role FROM "Profile" WHERE id=$1', [member]))[0].role, "MEMBER");
    for (const path of ["/admin", "/admin/chapters", "/translate", "/moderation", "/contribute/17/86"]) {
      assert.equal(await hasWorkspace(member, workspaceFor(path)), false);
    }
    assert.equal(await hasWorkspace(admin, "admin"), true);
    await assert.rejects(team.createInvite(member, { role: "EDITOR", novelId: a, email }), team.TeamError);
    await assert.rejects(issue("MODERATOR", a));
    await assert.rejects(issue("TRANSLATOR", null));
  });

  const grant = await issue("TRANSLATOR", a, email.toUpperCase());
  await t.test("single-use acceptance binds to the intended profile and rejects expired and revoked invitations", async () => {
    assert.equal((await team.inbox(email)).length, 1);
    await assert.rejects(team.acceptInvite(grant, other, email), team.TeamError);
    await assert.rejects(team.acceptInvite(grant, other, second), team.TeamError);
    const race = await Promise.allSettled([accept(grant), accept(grant)]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    await assert.rejects(accept(grant), team.TeamError);
    const expired = await issue("EDITOR", c);
    await sql(`UPDATE "TeamInvite" SET "expiresAt" = now() - interval '1 minute' WHERE id = $1`, [expired]);
    await assert.rejects(accept(expired), team.TeamError);
    const revoked = await issue("EDITOR", c);
    await team.revokeInvite(admin, revoked);
    await assert.rejects(accept(revoked), team.TeamError);
  });

  const edit = await issue("EDITOR", b);
  await accept(edit);
  const target = { novelId: a, chapterId: ca };
  const snapshot = row => ({ revisionId: row.id, version: row.version });
  const draft = markdown => ({ title: "Private title", markdown, sourceText: "", sourceRef: "private-reference" });
  const view = (actor, id = ca, novel = a) => revisions.revisionWorkspace(actor, id, novel);
  const initial = snapshot((await view(member)).history[0]);
  const save = (actor, expected, text, submit = false) =>
    revisions.saveRevision(actor, target, expected, draft(text), submit);
  const decide = (actor, row, approve = true, note = "") =>
    revisions.reviewRevision(actor, target, snapshot(row), approve, note);
  const select = (actor, row, previous = null) =>
    revisions.selectRevision(actor, target, snapshot(row), previous);
  const release = (actor, row) => releaseRevision(actor, target, snapshot(row));
  const read = async () => (await sql('SELECT c.*, r.markdown, r.html FROM "Chapter" c JOIN "RichText" r ON r.id=c."richTextId" WHERE c.id=$1', [ca]))[0];
  const future = await addChapter(a, 2);

  await t.test("translator A and editor B can only see eligible work", async () => {
    assert.equal((await view(member, future)).history[0].markdown, "original");
    assert.equal(await view(member, cb, b), null);
    assert.equal(await view(member, cc, c), null);
    assert.equal(await view(member, cc, a), null);
    const bookB = { novelId: b, chapterId: cb };
    const original = snapshot((await view(admin, cb, b)).history[0]);
    await assert.rejects(revisions.saveRevision(member, bookB, original, draft("bad"), false), team.TeamError);
    await assert.rejects(revisions.saveRevision(member, { novelId: a, chapterId: cc }, initial, draft("bad"), false), team.TeamError);
    await team.acceptInvite(await issue("TRANSLATOR", b, second), other, second);
    const request = await revisions.saveRevision(other, bookB, original, draft("review me"), true);
    assert.equal((await view(member, cb, b)).history[0].markdown, "review me");
    await assert.rejects(revisions.reviewRevision(member, bookB, snapshot(request), false, ""), team.TeamError);
    await revisions.reviewRevision(member, bookB, snapshot(request), false, "Check paragraph two");
    assert.equal(await view(member, cb, b), null);
    const resubmitted = await revisions.saveRevision(other, bookB, snapshot(request), draft("corrected"), true);
    assert.equal(resubmitted.number, 2);
    const history = (await view(member, cb, b)).history;
    assert.equal(history[1].note, "Check paragraph two");
    assert.equal(history[1].markdown, "review me");
    await assert.rejects(revisions.reviewRevision(member, bookB, snapshot(request), true, ""), team.TeamError);
    await revisions.reviewRevision(member, bookB, snapshot(resubmitted), true, "");
    assert.equal(await hasWorkspace(member, "admin"), false);
    assert.equal(await hasWorkspace(member, "moderator"), false);
  });

  await t.test("source-only revisions can be saved but cannot enter review", async () => {
    const futureTarget = { novelId: a, chapterId: future };
    const current = snapshot((await view(member, future)).history[0]);
    const sourceOnly = { ...draft(""), sourceText: "Corrected source" };
    const saved = await revisions.saveRevision(member, futureTarget, current, sourceOnly, false);
    assert.equal(saved.state, "DRAFT");
    assert.equal(saved.sourceText, sourceOnly.sourceText);
    assert.equal(saved.markdown, "");
    await assert.rejects(revisions.saveRevision(member, futureTarget, snapshot(saved), sourceOnly, true), /translation before requesting review/);
    await assert.rejects(revisions.saveRevision(member, futureTarget, snapshot(saved), draft("  "), false), /source text or a translation/);
  });

  await t.test("stale writers see the saved copy and approvals are pinned to the selected version", async () => {
    const saved = await save(member, initial, "private");
    await assert.rejects(save(member, initial, "stale"), e =>
      e instanceof revisions.RevisionConflict && e.current.markdown === "private");
    const first = await save(member, snapshot(saved), "first", true);
    await assert.rejects(save(member, snapshot(first), "overwrite"), team.TeamError);
    const same = await issue("EDITOR", a);
    await accept(same);
    assert.equal((await team.workQueue(member)).some(row => row.id === ca && row.role === "EDITOR"), false);
    await assert.rejects(decide(member, first), team.TeamError);
    await team.revokeInvite(admin, same);
    await assert.rejects(select(admin, first), team.TeamError);
    const independent = await issue("EDITOR", a, second);
    await team.acceptInvite(independent, other, second);
    await assert.rejects(decide(other, saved), team.TeamError);
    const race = await Promise.allSettled([decide(other, first), decide(admin, first)]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    await assert.rejects(sql('UPDATE "ChapterRevision" SET markdown=$1 WHERE id=$2', ["bad",first.id]));
    await assert.rejects(select(other, first), team.TeamError);
    await assert.rejects(release(admin, first), team.TeamError);
    await select(admin, first);
    const correction = await save(member, snapshot(first), "second", true);
    assert.equal(correction.number, 2);
    assert.equal((await view(admin)).history[1].selected, true);
    await assert.rejects(select(admin, correction, first.id), team.TeamError);
    await assert.rejects(release(member, first), team.TeamError);
    assert.equal((await read()).publishedAt, null);
    assert.equal((await read()).markdown, "original");
    await decide(other, correction);
    assert.equal((await view(admin)).history[1].selected, true);
    await assert.rejects(select(admin, correction), team.TeamError);
    await select(admin, correction, first.id);
    await assert.rejects(release(admin, first), team.TeamError);
    await release(admin, correction);
    const live = await read();
    assert.equal(live.markdown, "second");
    assert.ok(live.publishedAt);
    assert.equal((await view(admin)).history[1].markdown, "first");
    assert.equal((await sql('SELECT count(*)::int AS n FROM "Chapter" WHERE "novelId"=$1 AND serial=1',[a]))[0].n, 1);
    const third = await save(admin, snapshot(correction), "third **bold** <script>unsafe</script>", true);
    await decide(admin, third);
    await select(admin, third, correction.id);
    assert.deepEqual(await read(), live);
    assert.equal((await release(admin, third)).correction, true);
    const updated = await read();
    for (const field of ["id","novelId","slug","serial","number","volumeId","publishedAt","premium","richTextId"])
      assert.deepEqual(updated[field], live[field]);
    assert.match(updated.html, /<strong>bold/);
    assert.doesNotMatch(updated.html, /<script|private-reference/);
    await assert.rejects(release(admin, third), team.TeamError);
  });

  await t.test("missing, duplicate and unpublished earlier positions block a new release", async () => {
    assert.match(positionError(40,42), /Missing position 41/);
    assert.match(positionError(40,40), /Duplicate/);
    const later = await addChapter(a, 4);
    const key = snapshot((await view(admin, later)).history[0]);
    const lateTarget = { novelId: a, chapterId: later };
    const row = await revisions.saveRevision(admin, lateTarget, key, draft("later"), true);
    await revisions.reviewRevision(admin, lateTarget, snapshot(row), true, "");
    await revisions.selectRevision(admin, lateTarget, snapshot(row), null);
    await assert.rejects(releaseRevision(admin, lateTarget, snapshot(row)), /Publish chapter 2 first/);
  });

  await t.test("revocation denies an already opened editor", async () => {
    const futureKey = snapshot((await view(member, future)).history[0]);
    await assert.rejects(team.revokeInvite(other, grant), team.TeamError);
    await team.revokeInvite(admin, grant);
    await assert.rejects(revisions.saveRevision(member, {novelId:a,chapterId:future}, futureKey, draft("stale tab"), false), team.TeamError);
    assert.equal((await team.assignedNovels(member)).length, 1);
    await team.revokeInvite(admin, edit);
    assert.equal(await hasWorkspace(member, "contributor"), false);
  });

  await t.test("moderation is independent and immediately revocable", async () => {
    const mod = await issue("MODERATOR", null);
    await accept(mod);
    assert.deepEqual(await team.workspaceAccess(member), { admin: false, moderator: true, contributor: false });
    await team.revokeInvite(admin, mod);
    assert.equal(await hasWorkspace(member, "moderator"), false);
    const [record] = await sql('SELECT * FROM "TeamInvite" WHERE id=$1', [mod]);
    assert.ok(record.acceptedAt && record.revokedAt && record.invitedBy === admin && record.revokedBy === admin);
  });
});
