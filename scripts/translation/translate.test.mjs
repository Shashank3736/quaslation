import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { processWork } from "./translate.ts";

test("resume uses saved Markdown by slug and retries incomplete translations", async t => {
  const baseDir = await mkdtemp(path.join(tmpdir(), "translation-"));
  t.after(() => rm(baseDir, { recursive: true, force: true }));
  const work = "sample";
  const dir = path.join(baseDir, work);
  await mkdir(dir);
  const file = path.join(dir, "volume-001.json");
  const output = path.join(dir, "translated", "volume-001.json");
  const chapters = [1, 2, 3].map(serial => ({
    serial, slug: "chapter-" + serial, title: "題" + serial, sourceText: "本文" + serial,
    richText: { text: "本文" + serial, markdown: "本文" + serial, html: "本文" + serial },
  }));
  await writeFile(path.join(dir, "index.json"), JSON.stringify({ workId: work, title: "Sample", volumes: [{ number: 1 }] }));
  await writeFile(file, JSON.stringify({ workId: work, chapters }));

  const translate = t.mock.fn(async text => "Translated " + text);
  async function run(options = {}) {
    translate.mock.resetCalls();
    await processWork(baseDir, work, { baseDir, concurrency: 2, delayMs: 0, pretty: false, overwrite: false, ...options }, translate);
    return JSON.parse(await readFile(output, "utf8"));
  }

  const first = await run();
  assert.equal(first.chapters[0].richText.markdown, "Translated 本文1");
  assert.deepEqual(await run(), first);
  assert.equal(translate.mock.callCount(), 0);
  assert.deepEqual(await run({ maxChapters: 2, skipChapters: [1] }), first);
  assert.equal(translate.mock.callCount(), 0);

  // Progress says all three completed, but one result is missing and another contains the raw source.
  await writeFile(output, JSON.stringify({ ...first, chapters: [first.chapters[2], chapters[1]] }));
  assert.deepEqual(await run(), first);
  assert.equal(translate.mock.callCount(), 4);

  chapters[0].richText.markdown = chapters[0].sourceText = "**本文1**";
  await writeFile(file, JSON.stringify({ workId: work, chapters }));
  assert.equal((await run()).chapters[0].richText.markdown, "Translated **本文1**");
  assert.equal(translate.mock.callCount(), 2);
});
