# Ordered releases and timed access

Use the [4.0 launch runbook](launch-v4.md) to rehearse, switch traffic and recover.

## Publish a chapter

In **Admin → Releases**, open the chapter and select an approved revision. Set a UTC date and time and choose **Schedule release**, or publish immediately. Only admins can select, schedule, publish, correct or unlock. Replacing the selection keeps the schedule. Canceling removes the schedule and leaves the approval intact.

An early access day means 24 elapsed hours from actual publication. The default is seven days. Enter zero to release to everyone immediately. **Unlock now** ends early access. Applying a correction keeps the original URL, release date and public deadline. Guests see a short plain-text preview until the deadline. The reader checks the deadline directly. The job refreshes listings, both feeds and the sitemap and queues a public announcement.

Releases start at the first stored serial, across volumes. A gap, an unselected approval, an unscheduled chapter or a future time stops the run. Resolve the first blocker in **Releases** and the next run catches up in order. Publishing an earlier chapter manually also catches up consecutive due chapters. Readers can follow a novel from its page and manage follows from **Your profile**. Followers get one inbox item per novel per release batch in `/notifications`; corrections do not create another alert.

## Prepare the database

Back up the database and rehearse the upgrade on an isolated copy. Stop old publishing jobs before cutover. Apply the committed migrations with `npm run db:migrate` using the intended direct connection. Migration 0011 backfills release times and installs an import trigger. Schema push omits both.

Verify the legacy wall-clock time zone against a known publication. It defaults to UTC. If needed, set the PostgreSQL session options `quaslation.legacy_zone` (IANA zone) and `quaslation.delay_days` (whole days, default 7) on **both** migration and import connections before running them. A future legacy release aborts the import. Public chapters remain public. Old gated chapters get credit for elapsed time. Already expired deadlines generate no retrospective events. Future unlocks of imported chapters refresh caches without sending a Discord announcement. Compare original publication times, remaining deadlines and public counts before switching traffic.

## Activate the minute job

1. Set a random server-only `RELEASE_CRON_SECRET` of at least 32 characters in the deployment. Set `DISCORD_WEBHOOK_URL` for the release channel and `NEXT_PUBLIC_SITE_URL` for announcement links (defaults to https://quaslation.com). Leave webhooks unset on previews and rehearsals. Use the mock delivery suite to exercise retries.
2. Deploy the app. Check that unauthenticated POST requests to `/api/cron/releases` return 401. Test a bearer-authenticated POST in staging with disposable content. This call processes **all** due work in the database. Check that the deployment allows a 60-second function and that the URL is reachable without redirects or a deployment login.
3. In the target Supabase project enable [Cron](https://supabase.com/docs/guides/cron), pg_net and Vault. Following the [Supabase scheduling guide](https://supabase.com/docs/guides/functions/schedule-functions), store the complete canonical HTTPS endpoint ending in `/api/cron/releases` as `release_endpoint` in Vault and the same bearer value as `release_cron_secret`. Restrict changes to the endpoint to trusted operators. Run [install-cron.sql](install-cron.sql) once as the job owner. The application migration never installs a live job.
4. Inspect the named job in Cron history and its HTTP result in `net._http_response` or deployment logs. A successful SQL enqueue alone does not establish HTTP success. Expect a 200 each minute with counts for released, unlocked, failed, cache and discord. A 503 indicates at least one novel failed. Verify secrets, reachability and timeouts if requests fail. To pause, run `select cron.unschedule('quaslation-release-minute');` as the owner. Pending work remains durable. Rotate both secret values together.

## Verify and recover

Keep **Admin → Releases** open during rollout. Investigate eligible releases, unlocks or cache work delayed by four minutes. Check the job history and failed novel IDs. Retry by running the protected job again. A committed release and its delivery records survive an interrupted invocation. Cache refreshes are repeatable. A failed delivery cannot undo publication.

[Discord webhooks](https://docs.discord.com/developers/resources/webhook) use confirmation mode. Definite rejections retry with backoff. A timeout, an ambiguous response or an expired send lease leaves an uncertain result. Inspect the actual channel before choosing **Verified delivered** or **Verified missing · retry**. A missing webhook marks deliveries disabled. Configuring it later affects future posts only. Corrections refresh content without sending a new announcement.

Run `npm run test:releases` after the [local rehearsal](../auth/README.md) on a disposable database with no unrelated pending work. Run `npm run test:accounts` with the same fixture secret in the test process and server, and the webhook unset. CI exercises the release clock, retries, member and guest access, the inbox, discussion, both feeds and the sitemap.

Before enabling production, repeat in staging with real Cron. Warm the reader, release lists and both feeds. Hold chapter 42, make 43 and 44 overdue and schedule 45 in the future. Release 42, interrupt after commit and retry twice. Check for exactly one ordered batch of 42–44 and no public or member access to 45. Measure from eligibility until the member reader and listing both update. Repeat from the public deadline with a signed-out reader, including one check immediately before it. Both measurements must be under five minutes even with the test webhook offline. Check Discord separately and verify a correction keeps the original links and sends no additional alerts.
