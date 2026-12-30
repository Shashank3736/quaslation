# Quaslation 4.0 · Migration rehearsal

For the full snapshot, catalog enrichment, restore and sign-off steps see the [release runbook](../../releases/launch-v4.md#rehearse-the-final-copy).

Rehearse one novel on a **fresh, disposable** local Supabase project. Keep the live Clerk database untouched. Migration 0006 copies any existing legacy user identifiers into profiles, so only apply the migration history to an empty destination. The ordinary development command `db:copy-content` still skips comments.

## Run the synthetic rehearsal

Use Node from `.node-version`, Docker and Supabase CLI 3.8.0. Run from the repository root in a clean checkout. Confirm the local project named `quaslation` and port 54322 are free. If you already have a local Supabase project with data, use a separate environment. Keep production credentials, notification integrations and existing Next.js caches out of the rehearsal.

```sh
npm ci
supabase start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
export V4_REHEARSAL_URL='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
DIRECT_URL="$V4_REHEARSAL_URL" npm run db:migrate
npm run db:rehearse
```

The test checks the Drizzle journal against the applied migrations. A schema push skips SQL history and the Auth triggers. The import commands only accept explicit loopback URLs with a port and no query parameters. A standalone target must be named `quaslation_rehearsal` and provide `auth.users`. The scripts never load application connection strings.

The fixture exists only in its source session. It has four rich texts, one novel, two volumes, three chapters and three comments. Chapters 40 and 41 were published with different access flags. Chapter 42 is a draft and restarts numbering at 1 in the second volume. The original publication dates survive without recalculating unlocks. One reader returns to comment, one comment is hidden and another is edited.

The first run checks rollback on a broken volume link. Each run imports twice, compares checksums, rejects a changed discussion, checks Auth insert/update/delete triggers and inserts a draft in a rolled-back transaction. PostgreSQL may consume sequence values during this check. Review `scripts/output/v4/fixture.json` for row counts, SHA-256 digests, original dates, slugs, chapter order and visibility totals. Reports are gitignored.

CI runs [a separate Supabase job](../../../.github/workflows/nextjs-build.yml) on a disposable runner. It dumps the public data, resets that runner's database, reapplies migrations, restores the dump and compares reports. `V4_EXPECT_RESTORE=1` prevents the importer from silently repopulating an empty restore. After local testing, stop the local services with `supabase stop`.

## Rehearse at catalog scale

Use a separate, empty local PostgreSQL database named `quaslation_legacy` as the generated source. Set `V4_SOURCE_URL` to its explicit loopback URL with a port and no query or fragment. The seed command requires permission to create tables in that database. It rejects populated databases. Use the command only for generated data. Keep the single-novel fixture and any legacy backup in separate environments.

Set `V4_REHEARSAL_URL` to a fresh local target with Supabase Auth and no user accounts. Use a clean checkout with the pinned dependencies and no hosted credentials or webhooks.

```sh
umask 077
export V4_REHEARSAL_MODE=1 V4_LEGACY_ZONE=UTC V4_DELAY_DAYS=7
npm run db:rehearse:scale
DIRECT_URL="$V4_REHEARSAL_URL" npm run db:migrate
npm run db:rehearse:all
npm run db:rehearse:all -- --verify
cmp scripts/output/v4/imported.json scripts/output/v4/verified.json
```

The generator uses the first six migrations to build the legacy source and creates 19 novels, 55 volumes, 1,090 text records and 1,061 chapters. It uses local cover references and generated text only. Confirm 1,057 published chapters, four drafts and zero historical deliveries. Keep the source stable when checking a restore. To simulate a final sync, change a generated passage and use a new empty target. Follow the [catalog carryover and restore procedure](../../releases/launch-v4.md#rehearse-the-final-copy) and compare the restored data with the final pass. Do not seed again on top of the source.

## Rehearse an approved legacy snapshot

1. Record the source project, backup time, selected novel ID and source time convention privately. Restore a consistent backup to an isolated local database named `quaslation_legacy`. Use a read-only login with visibility into all selected rows, including hidden comments and drafts. Keep backups and URLs out of version control.
2. Prepare a **different empty target** with the same migrations as above. Set `V4_SOURCE_URL` to the local legacy database URL and `V4_REHEARSAL_URL` to the new target. Both hosts must be `127.0.0.1`. Do not use a tunnel to production.
3. Replace 17 with the approved novel ID and run `npm run db:rehearse:novel -- 17` twice. Compare `scripts/output/v4/novel-17.json` against the independent source inventory. Confirm the original timestamps against known releases before calculating timed unlocks. Legacy timestamps have no zone. The importer preserves their wall-clock values.
4. Check the actual cover loads from the target site and that the storage account will remain available. The import preserves the thumbnail reference only. Copy the asset separately if the old bucket will be retired. Resolve the novel's old `/chapter/…` links against the imported slugs in [the redirect map](../../../src/lib/config.ts).
5. Verify no Clerk IDs or personal details appear in free-form comment text before exposing the archive. The importer removes structured account information, while prose remains verbatim. Keep the archive private until review.

The source uses a repeatable-read, read-only transaction. It selects the novel, its volumes, chapters, referenced rich texts and novel discussion. Source SQL assigns author numbers by first comment ID within the novel. Only the anonymous projection reaches staging. No account, email or Clerk key columns are copied. The archive preserves comment IDs and links only to the novel. RLS is enabled with no client read policy. The novel page filters hidden rows on the server and shows the anonymous archive in pages of 50 behind a spoiler warning.

The destination locks content writes, stages batches in temporary tables, inserts in dependency order and restarts ID sequences transactionally. It compares each table in ID order before commit. Existing accounts or live comments block the run. Existing content must match the whole snapshot exactly. Any difference aborts the transaction. Investigate discrepancies on the copy and retry on a fresh target.

## Local baseline

A clean production build served the fixture on loopback. Both legacy chapter URLs below returned HTTP 307 to the corresponding novel routes. The cover at `/icon.jpg` returned image bytes and the public chapter rendered the fixture paragraph.

| Legacy chapter ID | Destination chapter slug |
| --- | --- |
| `clzs2ada52b6507o5g60qhdhq` | `the-boy-who-was-2ada-1-1` |
| `clzs32acf2c0707o5267v4l5k` | `raise-your-rank-32ac-1-2` |

Median navigation load event time in milliseconds over three Chromium 161 runs per viewport. Cold means a fresh browser context, warm means reload in that context. Both used the same running local server, no throttling and external host lookups disabled.

| Viewport | Landing page cold | Landing page warm | Public chapter cold | Public chapter warm |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 37 | 20 | 38 | 23 |
| 1440 × 900 | 38 | 21 | 38 | 21 |

These measurements cover `/` and the first chapter above on synthetic content. Repeat on a representative copy before setting release targets. A cached build from another database can reuse chapter lists, so start with a clean Next.js cache.
