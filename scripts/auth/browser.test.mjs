import { test } from "node:test";
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { localClient } from "../migrate/v4/rehearsal.mjs";

// Local Supabase and its local mail catcher only. No hosted credentials.
const base = process.env.V4_TEST_PORT === "3299" ? "http://localhost:3299" : "http://localhost:3000";
const mail = "http://127.0.0.1:54324/api/v1";
const submit = page => page.locator('form button[type="submit"]').click();
const seen = new Set();

async function followMail(page, email) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const { messages } = await (await fetch(mail + "/messages")).json();
    const item = messages.find(m => !seen.has(m.ID) && m.To.some(to => to.Address === email));
    if (item) {
      seen.add(item.ID);
      const { HTML } = await (await fetch(mail + "/message/" + item.ID)).json();
      const link = new URL(HTML.match(/href="([^"]+\/verify\?[^"]+)"/i)[1].replaceAll("&amp;", "&"));
      assert.ok(["127.0.0.1", "localhost"].includes(link.hostname));
      await page.goto(link.href);
      return;
    }
    await delay(250);
  }
  throw new Error("Confirmation did not reach the local mailbox.");
}

test("accounts, team access, draft conflicts, revision selection, live corrections and revocation", { timeout: 120000 }, async t => {
  const client = localClient(process.env.V4_REHEARSAL_URL);
  await client.connect();
  const browser = await chromium.launch();
  const staff = randomUUID() + "@example.com", reader = randomUUID() + "@example.com";
  const password = "Test!" + randomUUID();
  const novelSlug = randomUUID();
  const { rows: [book] } = await client.query(`
    WITH body AS (INSERT INTO "RichText" (text,html,markdown) VALUES ('','','') RETURNING id)
    INSERT INTO "Novel" (title,slug,"richTextId",thumbnail)
    SELECT $1,$1,id,'/logo/jellyfish-v4.png' FROM body RETURNING id, "richTextId"`, [novelSlug]);
  await client.query('INSERT INTO "Volume" ("novelId",number) VALUES ($1,1)', [book.id]);
  t.after(async () => {
    await browser.close();
    try {
      await client.query(`DELETE FROM "RevisionReview" WHERE "revisionId" IN (
        SELECT r.id FROM "ChapterRevision" r JOIN "Chapter" c ON r."chapterId"=c.id WHERE c."novelId"=$1)`, [book.id]);
      await client.query('DELETE FROM "ChapterRevision" WHERE "chapterId" IN (SELECT id FROM "Chapter" WHERE "novelId"=$1)', [book.id]);
      await client.query("DELETE FROM auth.users WHERE email IN ($1,$2)", [staff, reader]);
      await client.query('DELETE FROM "TeamInvite" WHERE email = $1', [reader]);
      const { rows: bodies } = await client.query('DELETE FROM "Chapter" WHERE "novelId"=$1 RETURNING "richTextId"', [book.id]);
      await client.query('DELETE FROM "Volume" WHERE "novelId"=$1', [book.id]);
      await client.query('DELETE FROM "Novel" WHERE id=$1', [book.id]);
      await client.query('DELETE FROM "RichText" WHERE id=ANY($1)', [[book.richTextId, ...bodies.map(b => b.richTextId)]]);
    } finally { await client.end(); }
  });
  const admin = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const member = await (await browser.newContext()).newPage();
  for (const [page, email] of [[admin, staff], [member, reader]]) {
    page.setDefaultTimeout(12000);
    await page.context().route("**/*", route => {
      const host = new URL(route.request().url()).hostname;
      return ["localhost", "127.0.0.1"].includes(host) ? route.continue() : route.abort();
    });
    await page.goto(base + "/auth/sign-up?next=/user-profile");
    await page.fill("#sign-up-email", email);
    await page.fill("#sign-up-password", password);
    await page.fill("#sign-up-confirm-password", password);
    await submit(page);
    await page.getByText(/Check your email for a confirmation/).waitFor();
    await followMail(page, email);
    await page.waitForURL(base + "/user-profile");
    await page.getByText("MEMBER", { exact: true }).waitFor();
  }
  await member.getByRole("button", { name: "Sign out" }).click();
  await member.waitForURL(base + "/");
  await member.goto(base + "/contribute");
  await member.waitForURL("**/auth/sign-in?next=*");
  await member.goto(base + "/auth/forgot-password");
  await member.fill("#forgot-password-email", reader);
  await submit(member);
  await followMail(member, reader);
  await member.waitForURL(base + "/auth/reset-password");
  await member.fill("#reset-password", password + "X");
  await member.fill("#reset-confirm-password", password + "X");
  await submit(member);
  await member.waitForURL(base + "/user-profile");
  await member.getByRole("button", { name: "Sign out" }).click();
  await member.waitForURL(base + "/");
  await member.goto(base + "/auth/sign-in?next=/user-profile");
  await member.fill("#sign-in-email", reader);
  await member.fill("#sign-in-password", password + "X");
  await submit(member);
  await member.waitForURL(base + "/user-profile");

  // Promote only the synthetic account just created on the disposable target.
  const promoted = await client.query(`UPDATE "Profile" SET role='ADMIN' WHERE email=$1 AND role='MEMBER'`, [staff]);
  assert.equal(promoted.rowCount, 1);
  const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
  await admin.goto(base + "/admin/providers");
  const provider = admin.locator("form").filter({ has: admin.getByRole("button", { name: "Add provider" }) });
  const adapter = provider.locator('[name=kind]');
  const credential = provider.locator('[name=credentialEnv]');
  assert.equal(await credential.inputValue(), "GEMINI_API_KEY");
  await adapter.selectOption("CUSTOM");
  assert.equal(await credential.inputValue(), "");
  await credential.fill("TRANSLATION_PROVIDER_CHAT");
  await adapter.selectOption("OPENAI_COMPATIBLE");
  assert.equal(await credential.inputValue(), "");
  await provider.locator('[name=name]').fill("Test provider");
  await credential.fill("GEMINI_API_KEY");
  await click(provider, "Add provider");
  await provider.getByRole("alert").filter({ hasText: "TRANSLATION_PROVIDER_" }).waitFor();
  await adapter.selectOption("GEMINI");
  assert.equal(await credential.inputValue(), "GEMINI_API_KEY");

  await admin.goto(base + `/admin/chapters/${book.id}/create`);
  await admin.fill('[name=title]', "Test chapter");
  // Leave the translation untouched. A source-only draft must be editable later.
  await admin.fill('[name=sourceText]', "Starting text");
  await admin.fill('[name=sourceRef]', "Private manuscript");
  await admin.fill('[name=volume]', "1");
  await click(admin, "Create draft");
  await admin.waitForURL("**/admin/chapters/edit/*");
  assert.equal(await admin.locator("textarea[name=sourceText]").inputValue(), "Starting text");
  assert.equal(await admin.locator("textarea[name=markdown]").inputValue(), "");
  await admin.fill("textarea[name=sourceText]", "Starting text corrected");
  await click(admin, "Save draft");
  await admin.getByText("Draft saved.", { exact: true }).waitFor();
  await admin.reload();
  assert.equal(await admin.locator("textarea[name=sourceText]").inputValue(), "Starting text corrected");
  await click(admin, "Request review");
  await admin.getByText("Enter a translation before requesting review.", { exact: true }).waitFor();
  const adminEdit = admin.url();
  const chapterId = Number(adminEdit.split("/").at(-1));
  await admin.goto(base + "/admin/team");
  await admin.getByLabel("Reader email").fill(reader);
  await admin.locator('select[name="novelId"]').selectOption(String(book.id));
  await admin.getByRole("button", { name: "Create invitation" }).click();
  await admin.getByText(reader).waitFor();
  assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await member.reload();
  await member.getByRole("button", { name: "Accept invitation" }).click();
  await member.getByRole("link", { name: "Your assignments" }).click();
  await member.getByText("Open draft", { exact: false }).first().click();
  const editor = member.locator("textarea[name=markdown]");
  // Wait for the App Router transition before opening the same draft in a second tab.
  await editor.waitFor();
  const stale = await member.context().newPage();
  await stale.goto(member.url());
  await stale.locator("textarea[name=markdown]").fill("Concurrent edit");
  await editor.fill("Saved once");
  await member.getByRole("button", { name: "Save draft" }).click();
  await member.getByText("Draft saved.").waitFor();
  await click(stale, "Save draft");
  await stale.getByText(/Saved copy · r1/).waitFor();
  assert.equal(await stale.locator("textarea[name=markdown]").inputValue(), "Concurrent edit");
  await stale.close();
  await click(member, "Request review");
  await member.getByText("Waiting for review").waitFor();
  await admin.goto(adminEdit);
  await click(admin, "Approve r1");
  await click(admin, "Select r1 for release");
  await admin.getByText("Selected · r1", { exact: true }).waitFor();
  const { rows: [chapter] } = await client.query('SELECT slug FROM "Chapter" WHERE id=$1', [chapterId]);
  const publicUrl = base + "/novels/" + novelSlug + "/" + chapter.slug;
  const readerPage = await member.context().newPage();
  await readerPage.goto(publicUrl);
  assert.doesNotMatch(await readerPage.content(), /Saved once|Private manuscript|Starting text/);
  assert.equal(await readerPage.locator('article[aria-label="Chapter content"]').count(), 0);
  await admin.goto(base + "/admin/chapters/" + book.id);
  await admin.getByText(/r1 · approved · r1 selected/).waitFor();
  await admin.goto(adminEdit);
  await member.reload();
  await editor.fill("Second revision");
  await click(member, "Request review");
  await member.getByText("Waiting for review").waitFor();
  await admin.reload();
  await admin.getByText("Selected · r1", { exact: true }).waitFor();
  await click(admin, "Approve r2");
  await click(admin, "Replace r1 with r2");
  const guest = await browser.newPage();
  guest.setDefaultTimeout(12000);
  assert.equal((await guest.request.get(base + "/api/users/unknown")).status(), 404);
  await guest.route("**/*", route => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
  const path = new URL(publicUrl).pathname;
  const listing = guest.locator(`a[href="${path}"]`).first();
  const feeds = async visible => {
    for (const route of ["/rss.xml", "/novels/" + novelSlug + "/rss.xml", "/chapters/sitemap.xml"]) {
      const result = await guest.request.get(base + route);
      assert.equal(result.status(), 200, route);
      assert.equal((await result.text()).includes(path), visible, route);
    }
  };
  const cron = base + "/api/cron/releases";
  assert.equal((await guest.request.post(cron)).status(), 401);
  const tick = async () => {
    const result = await guest.request.post(cron, { headers: { Authorization: "Bearer " + process.env.RELEASE_CRON_SECRET } });
    assert.equal(result.status(), 200);
    return result.json();
  };
  await guest.goto(publicUrl);
  const catalog = base + "/novels/" + novelSlug;
  await guest.goto(catalog);
  await guest.getByText("No published chapters yet.").waitFor();
  assert.doesNotMatch(await guest.content(), /Test chapter|Second revision|Private manuscript/);
  await guest.goto(base + "/home");
  await feeds(false);
  await client.query('INSERT INTO "NovelFollow" ("profileId","novelId") SELECT id,$1 FROM "Profile" WHERE email=$2', [book.id, reader]);
  await admin.fill("[name=schedule]", new Date(Date.now() + 3600000).toISOString().slice(0,16));
  await click(admin, "Schedule release");
  await admin.getByText("Update schedule", { exact: true }).waitFor();
  assert.equal((await tick()).released, 0);
  const queue = await admin.context().newPage();
  await queue.goto(base + "/admin/chapters");
  await queue.getByRole("link").filter({ hasText: novelSlug }).filter({ hasText: "Member release" }).waitFor();
  await client.query(`UPDATE "ChapterRelease" SET "scheduledAt"=now()-interval '4 minutes 10 seconds'
    WHERE "chapterId"=$1`, [chapterId]);
  await queue.reload();
  await queue.getByRole("alert").filter({ hasText: "Over four minutes late" }).first().waitFor();
  await queue.close();
  const targetTime = new Date().toISOString().slice(0,16);
  await admin.fill("[name=schedule]", targetTime);
  await click(admin, "Update schedule");
  await admin.getByText("Scheduled · " + new Date(targetTime + "Z").toUTCString()).waitFor();
  const schedule = await client.query('SELECT "scheduledAt" FROM "ChapterRelease" WHERE "chapterId"=$1', [chapterId]);
  const due = +schedule.rows[0].scheduledAt;
  assert.equal((await tick()).released, 1);
  await admin.reload();
  await admin.getByText("Live · r2", { exact: true }).waitFor();
  await readerPage.goto(publicUrl);
  await readerPage.locator("article").getByText("Second revision").first().waitFor();
  const { rows: [release] } = await client.query(
    'SELECT "releasedAt", "publicAt" FROM "ChapterRelease" WHERE "chapterId"=$1', [chapterId]);
  assert.equal(await readerPage.locator("[data-reader-chapter] time").first().getAttribute("datetime"),
    release.releasedAt.toISOString());
  assert.doesNotMatch(await readerPage.content(), /Private manuscript/);
  await guest.goto(publicUrl);
  await guest.getByRole("heading", { name: "Early access" }).waitFor();
  assert.equal(await guest.locator("time").filter({ hasText: "Public unlock" }).getAttribute("datetime"),
    release.publicAt.toISOString());
  assert.doesNotMatch(await guest.content(), /Second revision|Saved once|Private manuscript/);
  await guest.goto(base + "/home");
  await guest.getByRole("tab", { name: "Early access" }).click();
  await listing.waitFor();
  assert.doesNotMatch(await guest.content(), /Second revision/);
  console.log("Member release to reader and warm list (ms)", Date.now() - due);
  assert.ok(Date.now() - due < 300000);
  await guest.goto(catalog);
  const search = guest.getByRole("searchbox", { name: "Search published chapters" });
  await search.fill("Second revision");
  await guest.getByText("No matching chapters.").waitFor();
  await search.fill("Test chapter");
  await guest.getByRole("link", { name: /Test chapter.*Early access/ }).waitFor();
  await feeds(false);
  await readerPage.goto(base + "/notifications");
  await click(readerPage, "Mark read");
  await readerPage.getByRole("button", { name: "Mark read" }).waitFor({ state: "hidden" });
  await readerPage.goto(publicUrl);
  await click(admin, "Translation");
  await admin.locator("textarea[name=markdown]").fill("Live correction");
  await click(admin, "Request review");
  await click(admin, "Approve r3");
  await click(admin, "Replace r2 with r3");
  await admin.getByText("Selected · r3", { exact: true }).waitFor();
  await readerPage.reload();
  await readerPage.locator("article").getByText("Second revision").first().waitFor();
  await click(admin, "Apply correction r3");
  await admin.getByText("Live · r3", { exact: true }).waitFor();
  await readerPage.reload();
  await readerPage.locator("article").getByText("Live correction").first().waitFor();
  await client.query(`INSERT INTO "Comment" ("novelId","chapterId","userId",content)
    SELECT $1,$2,id,'Release discussion' FROM "Profile" WHERE email=$3`, [book.id, chapterId, reader]);
  const comments = base + "/api/comments?novelId=" + book.id + "&chapter=" + chapter.slug;
  assert.deepEqual((await (await guest.request.get(comments)).json()).comments, []);
  assert.equal((await (await readerPage.request.get(comments)).json()).comments.length, 1);
  await guest.goto(publicUrl);
  assert.doesNotMatch(await guest.content(), /Live correction|Release discussion/);
  await feeds(false);
  const unlock = Date.now() - 1000;
  await client.query(`UPDATE "ChapterRelease" SET "releasedAt"=now()-interval '7 days 1 second', "publicAt"=now()-interval '1 second'
    WHERE "chapterId"=$1`, [chapterId]);
  assert.equal((await tick()).unlocked, 1);
  // Fit the whole page in one viewport. Completion must not require a scroll event.
  await guest.setViewportSize({ width: 1280, height: 4096 });
  await guest.reload();
  await guest.locator("article").getByText("Live correction").first().waitFor();
  await guest.locator('progress[aria-label="Chapter progress"][value="100"]').waitFor({ state: "attached" });
  await guest.setViewportSize({ width: 1280, height: 720 });
  await guest.goto(base + "/home");
  await listing.waitFor();
  console.log("Public unlock to reader and warm list (ms)", Date.now() - unlock);
  assert.ok(Date.now() - unlock < 300000);
  await feeds(true);
  await guest.goto(catalog);
  await guest.getByRole("link", { name: /Test chapter/ }).waitFor();
  assert.equal(await guest.getByText("Early access", { exact: true }).count(), 0);
  assert.equal((await (await guest.request.get(comments)).json()).comments.length, 1);
  assert.equal((await tick()).unlocked, 0);
  await guest.close();
  await readerPage.close();
  await admin.goto(base + "/admin/team");
  await member.reload();
  await editor.fill("Private test text");
  await admin.getByRole("listitem").filter({ hasText: reader }).getByRole("button", { name: "Revoke" }).click();
  await admin.getByRole("listitem").filter({ hasText: reader }).getByText(/Revoked ·/).waitFor();
  await member.getByRole("button", { name: "Save draft" }).click();
  await member.getByText(/Access revoked/).waitFor();
  assert.equal(await member.locator("textarea[name=markdown]").inputValue(), "Private test text");
  const saved = await client.query('SELECT markdown FROM "ChapterRevision" WHERE "chapterId"=$1 ORDER BY number', [chapterId]);
  assert.deepEqual(saved.rows.map(r => r.markdown), ["Saved once", "Second revision", "Live correction"]);
  for (const path of ["/admin/team", "/translate", "/contribute/17/86", "/moderation"]) {
    await member.goto(base + path);
    await member.waitForURL(base + "/");
  }

  const { rows: [author] } = await client.query(`UPDATE "Profile" SET username=NULL,
    "firstName"='PrivateFirst', "lastName"='PrivateLast', "imageUrl"='https://example.invalid/private-avatar'
    WHERE email=$1 RETURNING id`, [staff]);
  await client.query(`INSERT INTO "Comment" ("novelId","userId",content)
    VALUES (17, $1, 'Moderation sample')`, [author.id]);
  await admin.getByLabel("Reader email").fill(reader);
  await admin.locator('select[name="role"]').selectOption("MODERATOR");
  await admin.getByRole("button", { name: "Create invitation" }).click();
  await admin.getByText("All discussions", { exact: false }).first().waitFor();
  await member.goto(base + "/user-profile");
  await member.getByRole("button", { name: "Accept invitation" }).click();
  await member.getByRole("link", { name: "Moderation" }).click();
  const discussion = member.getByRole("row").filter({ hasText: "Moderation sample" });
  await discussion.getByText("Reader", { exact: true }).waitFor();
  const dashboard = await (await member.request.get(base + "/moderation")).text();
  assert.match(dashboard, /Moderation sample/);
  assert.doesNotMatch(dashboard, /PrivateFirst|PrivateLast|private-avatar/);
  assert.ok(!dashboard.includes(author.id));
  await discussion.getByRole("button", { name: "Hide", exact: true }).click();
  await discussion.getByRole("button", { name: "Unhide", exact: true }).click();
  await discussion.getByRole("button", { name: "Hide", exact: true }).waitFor();
  assert.equal(await discussion.getByRole("button", { name: "Delete" }).count(), 0);

  // Closing the only report must leave both moderation decisions reversible.
  await client.query(`INSERT INTO "ProfileVisibility" ("profileId","profilePublic","reviewsPublic")
    VALUES ($1,true,true) ON CONFLICT ("profileId") DO UPDATE SET "profilePublic"=true,"reviewsPublic"=true`, [author.id]);
  const { rows: [review] } = await client.query(`INSERT INTO "Review" ("novelId","profileId",content,rating,"ratingRemoved")
    VALUES ($1,$2,'Review to restore',4,true) RETURNING id`, [book.id, author.id]);
  await client.query(`INSERT INTO "CommunityReport" (target,"targetId","reporterId",reason)
    SELECT 'REVIEW',$1,id,'SPAM' FROM "Profile" WHERE email=$2`, [review.id, reader]);
  await client.query('UPDATE "ProfileVisibility" SET "reviewsPublic"=false WHERE "profileId"=$1', [author.id]);
  await client.query(`UPDATE "Review" SET content='Private edit after report',rating=2 WHERE id=$1`, [review.id]);
  const privateDashboard = await (await member.request.get(base + "/moderation")).text();
  assert.match(privateDashboard, /This review is now private/);
  assert.doesNotMatch(privateDashboard, /Private edit after report/);
  await client.query(`UPDATE "Review" SET content='Review to restore',rating=4 WHERE id=$1`, [review.id]);
  await client.query('UPDATE "ProfileVisibility" SET "reviewsPublic"=true WHERE "profileId"=$1', [author.id]);
  await member.reload();
  await click(member, "Hide review");
  const moderated = member.locator("#moderated-reviews article").filter({ hasText: "Review to restore" });
  await click(moderated, "Restore review");
  await moderated.getByRole("button", { name: "Restore review" }).waitFor({ state: "hidden" });
  await click(moderated, "Restore rating");
  await moderated.waitFor({ state: "detached" });
  const { rows: [restored] } = await client.query(`SELECT r."isHidden", r."ratingRemoved", c.state
    FROM "Review" r JOIN "CommunityReport" c ON c.target='REVIEW' AND c."targetId"=r.id WHERE r.id=$1`, [review.id]);
  assert.deepEqual(restored, { isHidden: false, ratingRemoved: false, state: "RESOLVED" });
});
