# Quaslation 4.0 release runbook

**Local rehearsal and development upgrade passed on 2026-12-30 UTC. Production remains on hold.** The import and restore tests used isolated databases with generated content. No hosted chapters, profiles or credentials were exported.

## Development upgrade

The linked `quaslation-dev` project already used Supabase Auth and matched migrations 0000–0007. We tested 0008–0016 in a rolled-back transaction, then applied the same SQL in a transaction with checks before commit. Supabase listed no recovery point. The development upgrade used UTC and a seven-day delay for legacy early access. Confirm the original time zone separately for production.

The application connection verified all 17 migration hashes, 35 tables with row security enabled, 17 sequence counters, one confirmed administrator and three Auth triggers. Migration 0013 cleared one email-derived username. Existing catalog data matched, with 1,061 revisions, 1,057 public chapters across 16 readable novels, four private drafts and zero retrospective alerts. All 308 previously gated publications had passed their original deadlines. The upgrade left the scheduler, webhooks and translation providers inactive. Verify the deployed preview and release clock separately before relying on automatic publication.

## Evidence for this candidate

The tested working tree was on `v4`, based on `fd10e01` with uncommitted candidate changes. The local production build used Node 26.13.1, PostgreSQL 17.12, Supabase Auth 2.201.0 and Mailpit 1.35.1. Local mail stayed in Mailpit. The rehearsal assumed UTC and seven elapsed days for generated early access.

| Gate | Verified locally | Required before opening writes |
| --- | --- | --- |
| Database | All migrations through 0016, independent restore comparison and the separate upgrade from 0007 passed. | Verify the final source inventory, time zone, actual assets and storage permissions in the controlled release environment. |
| Accounts and team | Real local Auth signup, confirmation, login, recovery, member denial, invitation, revocation, stale drafts, approval, live correction and moderation passed. | Check the deployed callback allowlist and mail delivery, first administrator identity and member denial. |
| Publishing | One-minute local HTTP checks returned 200. A missing bearer returned 401. Three eligible chapters released together after 56.115 s and unlocked after 54.953 s. A future chapter remained inaccessible. | Verify the actual Supabase Cron and pg_net heartbeat, hosting timeouts and production destination. Only Vault was present among the three scheduling extensions inspected on development. |
| Translation and community | The provider mock enforced the rehearsal pause, daily character and request caps. A private review remained hidden. The browser suite verified hide and restore with a moderator. | Verify enabled provider credentials, approved budgets, reporting, webhook routing and role cache isolation in the intended environment. |
| Reading and discovery | Guest position 23 imported on a phone-sized viewport and resumed at index 23 in a separate desktop login. Library saves cleared from view on sign-out. Alias and status search, keyboard controls and 200% text passed. | Repeat on physical devices with final content, review the [reader notice](reader-notice.md) and assign the owners below. |
| Build | Clean locked install, lint, type check, production build, local preflight, 20 migration, reading, team and publishing checks plus the account browser suite passed. | Record the exact release commit and deployment, repeat CI on that revision and resolve any differences. |

### Migration and restore

The [generated scale fixture](../migrate/v4/README.md#rehearse-at-catalog-scale) matched the development totals of 19 novels, 55 volumes, 1,061 chapters and 1,090 rich texts. It included 10 undated but readable novels, 10 unreferenced rich texts, 308 historically gated publications and four drafts. The import produced 1,061 revisions, 1,057 public releases and zero alerts. Development contained zero comments. A separate fixture verified anonymous authors, hidden and edited comments and rollback. The generated bodies totaled 29,005,537 bytes against an aggregate 27,946,628 bytes on development.

| Operation | Elapsed |
| --- | ---: |
| Initial full import and reconciliation | 419 ms |
| Final import with a corrected opening, catalog enrichment and second verification | 1,269 ms |
| PostgreSQL public data dump, 39,101,828 bytes | 618 ms |
| Data restore in one transaction | 464 ms |
| Entire recovery from a fresh Auth database through migration, restore and independent comparison | 1,742 ms |
| Separate migration from 0007 through 0016 on generated data | 63 ms |

The corrected source and restored per-novel reports compared byte-for-byte. Sorted row digests matched for all 35 public tables, including editorial enrichment. Last values matched for 17 public sequences. The separate upgrade retained the synthetic administrator and all four content digests. PostgreSQL warned about the self-reference in live comments. The pre-account dump had no live comments and restored with constraints enabled. This timing excludes Auth, Storage and off-machine disaster recovery.

### Release clock and cache

The local worker polled at 60-second intervals. The first poll held two overdue chapters behind a missing earlier schedule. Once that chapter became eligible, the next poll released all three in order. The public deadline was shortened on the isolated copy for the unlock measurement. Immediately before unlock, warmed guest pages withheld full text and both feeds and the chapter sitemap excluded the new chapters. After unlock the feeds each contained three new items. Sitemaps matched all 1,060 public chapters and 16 readable novels. The next draft returned 404. Two legacy routes returned 307 and the fixture cover returned image bytes.

Six cache refreshes were confirmed. The immediate retry did no additional work. Three synthetic Discord jobs stayed pending with zero attempts. Historical content produced zero delivery jobs. The separate mock suite covered retries and uncertain responses. Never connect rehearsal queues to a production sender.

### Performance

Median Chromium 161 load event in milliseconds over three fresh contexts and reloads, no throttling, external hosts blocked. The [baseline](../migrate/v4/README.md#local-baseline) used one small novel. The generated reader had 73 paragraphs, so these results describe the local workloads and do not predict hosted latency. At 200% root text the landing page, chapter, filtered catalog, library and novel detail stayed within both viewport widths.

| Viewport | Landing cold / warm, baseline → candidate | Chapter cold / warm, baseline → candidate |
| --- | --- | --- |
| 390 × 844 | 37 / 20 → 41 / 27 | 38 / 23 → 54 / 31 |
| 1440 × 900 | 38 / 21 → 43 / 24 | 38 / 21 → 50 / 25 |

## Assign responsibility

Record a named person for each responsibility, the release commit, destination references, deployment IDs, snapshot IDs and UTC times. Keep unresolved exceptions with their impact, owner and evidence of resolution. Stop for any unexplained discrepancy, leaked data, access failure, duplicate alert, missing restore or eligible release taking five minutes or longer.

- The release lead decides whether to proceed, freezes writes, controls traffic and orders rollback.
- The database owner takes backups, restores and times the copy, compares manifests, protects the old database and preserves any new activity.
- The archive reviewer signs off on authorship removal, moderation, examples of corrections and deletions, chapter order, URLs, catalog enrichment and storage access.
- The operations owner checks deployment settings and credentials, controls the sole scheduler and delivery process, and watches the first full unlock cycle.
- The designated administrator verifies access with a separate member and signs off on the staff and reader journeys.

## Rehearse the final copy

1. Follow the [isolation requirements](../migrate/v4/README.md). Use a protected machine, private backup storage and a clean checkout without hosted environment files. Use the pinned Node version. Restore an approved, consistent legacy snapshot to `quaslation_legacy` with a read-only login that can see all content. Take a separate inventory of IDs, counts, publication times, hidden and edited records, titles and cover references by novel. Check the wall-clock zone against known releases.
2. Use an empty Supabase database with Auth. Supply explicit `V4_SOURCE_URL` and `V4_REHEARSAL_URL` as PostgreSQL URLs with credentials, host `127.0.0.1`, explicit port and no query or fragment. Target database must be `quaslation_rehearsal` or Supabase local `54322/postgres`. Never tunnel to live services. Set `V4_LEGACY_ZONE` to the verified IANA name. `V4_DELAY_DAYS` defaults to seven elapsed days. Keep those settings identical for every pass.
3. Run from the repository root. Keep all jobs, Auth signups and staff activity off until the copy and restore are signed off.

```sh
umask 077
export DIRECT_URL="$V4_REHEARSAL_URL" POSTGRES_URL="$V4_REHEARSAL_URL"
npm run db:migrate
time npm run db:rehearse:all
npm run db:rehearse:all -- --verify
cmp scripts/output/v4/imported.json scripts/output/v4/verified.json
```

The import compares preserved columns in both directions by counts and ordered checksums, globally and by novel. It numbers authors separately per novel and verifies the initial revisions, serial continuity, draft boundaries, original unlock deadlines and empty alert queues. A populated destination is compared only. Verification rejects an empty restore. Keep the JSON reports and separate timing files under `scripts/output/v4` privately for each pass before running again. Investigate mismatches on an isolated copy. Recreate the target from scratch after source changes. Never apply migration 0006 in place to the Clerk site.

4. If editors enriched a previous copy, restore that database privately as `quaslation_catalog`. Set `V4_CATALOG_URL` with the same loopback restrictions. Run `npm run db:rehearse:catalog` once against the fresh import. Review `catalog.json` and rerun the verification and comparison above. The copy checks IDs and slugs, carries over additional title fields, statuses, terms, credits, sources and staff picks, and omits staff identities. Reconcile removed or renamed books explicitly. New novels require editorial review. Apply core title, synopsis and cover corrections to the authoritative source before the freeze.
5. Verify anonymous author continuity within each novel and inspect prose for identifying details. Compare visible, hidden, edited and deleted posts. Check first and last pages. Verify every cover URL and content type, target bucket permissions, denied unauthorized writes, stable slugs and redirect destinations. Compare guest sitemaps and the global and per-novel feeds against public deadlines and the 30-day feed window.
6. Back up the verified **pre-account** target. Keep an encrypted copy outside the source machine. For an isolated public-data restore, use a matching PostgreSQL client and private libpq service definitions. The source must contain only reviewed import data. Inspect the dump for unrelated tables and credentials. Provision a second empty Supabase target and run the same committed migrations there first.

```sh
time pg_dump --dbname=service=v4_reviewed --data-only --schema=public --no-owner --no-privileges --file="$PRIVATE_DIR/v4.sql"
time psql -X --dbname=service=v4_empty --set=ON_ERROR_STOP=1 --single-transaction --file="$PRIVATE_DIR/v4.sql"
```

Point the loopback target variables at the restored copy and repeat `--verify` and `cmp`. Independently compare the catalog tables and sequences. Rehearse full provider backup recovery, including storage, separately. A public data dump alone cannot recover Auth or storage. If a deadline elapsed during transfer, reconcile the timing discrepancy on a fresh import before proceeding. Record elapsed times from freeze through validation and from backup through usable restore.

## Validate the environment

Use explicit exported environment values. The preflight reads the process environment only. Set a new non-secret `V4_CACHE_EPOCH` for each replacement snapshot before building and use the same value at runtime. Use a clean Next.js build cache, isolated Redis credentials or no Redis, separate Auth projects and separate site origins. Never reuse preview queues in production.

- Local and preview require `V4_REHEARSAL_MODE=1`, both Discord webhook variables unset and separate synthetic credentials. This suppresses application translation requests and Discord posts. Keep standalone pipelines stopped. Local also requires loopback site and Auth URLs, no Redis and the rehearsal database for both connections.
- Set `RELEASE_CRON_SECRET` to a unique random server-only secret of at least 32 characters. Use the configured Supabase publishable key and exact site origin. For hosted checks set `V4_ADMIN_ID` after [verifying the first administrator](../auth/README.md#verify-the-first-production-administrator). Supply independently confirmed destination references and origins without trailing slashes. Run only the command for the environment under review.

```sh
npm run release:preflight -- local
npm run release:preflight -- preview "$PREVIEW_REF" "$PREVIEW_ORIGIN"
npm run release:preflight -- production "$PRODUCTION_REF" "$PRODUCTION_ORIGIN"
```

- Check that Auth site URL, confirmation and recovery links, callback allowlist and `/auth/callback` return to the intended host. Verify the publishable key belongs to that project by signing in. Check both direct and runtime database connections. Preflight validates their URLs and queries the direct connection. Confirm Redis isolation with a role change. Review each provider endpoint, credential scope, daily requests per translator and total daily characters against the approved budget. Use mocks for exhaustion, retry and failure. Preflight checks configuration and backlog only.
- Production requires rehearsal mode off and the approved HTTPS release webhook. Verify the support destination separately. Keep scheduler installation and public access disabled until authorized. Never send a test announcement to production.

## Verify the candidate

Run `npm ci`, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Follow the [CI fixture sequence](../../.github/workflows/nextjs-build.yml) on its own disposable Supabase with Mailpit for `db:rehearse`, `test:reading`, `test:team`, `test:releases` and `test:accounts`. The release suite advances a simulated clock across the whole database. Use its single-book fixture with no unrelated pending deadlines. Keep webhooks unset and leave rehearsal mode unset only in the mock delivery test process.

On a protected preview, check the following against the signed-off snapshot and use a separate disposable copy for writes.

1. Inspect public, member-only and draft chapters as guest, member, assigned staff and unassigned staff. Confirm hidden archive posts stay absent. Test registration, reset, denial of self-granted roles and immediate revocation.
2. Invite per novel, save conflicting drafts, request changes, approve, self-approve as admin, correct a published chapter and confirm stable URL, timestamps and revision history. Check glossary and provider usage limits. Only administrators may publish.
3. Follow the [minute job and catch-up exercise](README.md#verify-and-recover). Record authenticated HTTP status, `finishedAt`, counts and observed reader and listing times. Warm both feeds, sitemaps, reader, discussion, recommendations and listings just before unlock. Retry after commit. Expect one announcement for new public releases and only cache work for imported unlocks. Inspect pending jobs without sending. Alert at four minutes.
4. Verify progress across reload, sign-in and two devices, rereading, reader preferences and keyboard controls. Check privacy from a different account, moderation, spoilers, reviews, favorites, recommendations, search, filters and narrow screens at 200% zoom. Repeat the performance comparison.

## Switch and recover

1. Freeze all old writes including imports, staff edits, account changes and scheduled work. Take a restorable final snapshot and preserve the prior deployment, database and storage. Repeat the full copy from that snapshot so corrections, hidden posts and deletions are included. Apply the reviewed catalog copy. Compare reports to the final inventory and account for every change since rehearsal.
2. Restore to the empty, privately reachable final destination using the rehearsed procedure. Independently compare all table counts, per-novel hashes and metadata there before enabling signups. Keep the production scheduler off. Verify the first admin, fresh member, sample chapters in each state, archive, zero historical alerts, cache isolation and production preflight. Record all evidence and the release lead’s approval.
3. Route traffic with public writes still closed. Confirm only one production [minute job](README.md#activate-the-minute-job) will process releases and deliveries. Verify guest and member reads and the first HTTP heartbeat. Open writes only after these checks. Track authentication failures, application errors, release and unlock delay, stale pages, provider use and pending or uncertain deliveries through the first full unlock cycle.
4. **Before opening writes**, on failure stop v4 jobs, return traffic to the recoverable old site and investigate. **After opening writes**, pause affected actions and jobs, preserve new accounts, drafts, comments, progress and delivery records, and prefer a forward fix. If traffic must move back, keep the old site read-only until the two histories are reconciled. Never restore over new activity or replay a confirmed announcement. Verify ambiguous deliveries in the channel before retrying.
5. Unschedule the minute job as documented. `V4_PAUSE_RELEASES=1` after redeployment also blocks cron and manual publishing and unlocking. It does not freeze signups, drafts, scheduling, comments or time-based reader access. Enforce the wider write freeze at ingress and on all direct writers. Record when each control changed and who verified recovery.
