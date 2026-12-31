# Quaslation 4.0 · Accounts and access

The live Clerk site stays separate. Use a fresh Supabase project with the SQL history applied to an empty database. Run the [content rehearsal](../migrate/v4/README.md) before creating accounts. Registration creates a member profile keyed by the Supabase user UUID. Neither an email match nor signup metadata grants staff permissions.

## Invite and manage the team

1. An administrator opens **Team** at `/admin/team`, enters the reader's email and chooses one role. A translator or editor grant covers one novel, including future volumes. Moderation covers all current discussions. Only the initial administrator procedure below grants site administration.
2. The recipient registers or signs in and confirms their email. They open `/user-profile` and accept the invitation. Delivery is in-app only, so a teammate who hasn't registered needs to know to visit the site. A pending invitation expires after seven days. Acceptance consumes it once. Active access lasts until revoked.
3. Issue separate invitations for other roles. The same reader can translate one novel and edit another. Revoking one role preserves the rest. An administrator can also cancel pending invitations. The team page shows current access and history.
4. Translators open drafts and start corrections at `/contribute`. Editors can review submissions on assigned novels when they did not contribute to that revision. Administrators can also review their own submissions. See [the revision workflow](#chapter-revisions-and-release-selection).
5. Moderators use `/moderation` to hide or restore current comments. Permanent deletion, `/admin` and `/translate` require site administration. The anonymous archive remains separate.

Workspace reads use the authenticated UUID and current PostgreSQL grants. The proxy checks protected navigation and server actions repeat authorization. Draft writes lock the assignment and chapter and check the submitted version. Redis does not decide access. Acceptance and revocation invalidate the role entry and refresh workspace paths. An already loaded page can retain text, but a revoked save cannot change it in the database.

## Chapter revisions and release selection

Apply migration `0010_revision_review.sql` with `npm run db:migrate` on the isolated v4 database. The SQL includes a backfill and triggers that a schema push skips. Existing publications get a live original with no fabricated reviewer. Existing drafts and submissions survive. If a legacy publisher released a chapter with a private submission pending, the original stays live and that submission becomes revision 2. Later CLI and rehearsal imports get an initial revision at transaction commit.

1. Create a draft under **Releases** or open an existing chapter. Title, private source reference and Markdown belong to the revision. The canonical URL, number, volume and serial stay fixed. A save increments the draft version. If another person saved first, compare the saved copy with your unsaved text and copy any changes you want to keep before reloading.
2. **Request review** freezes that version. An assigned editor or administrator can approve it or request changes with a note. A rejected submission stays in history. Addressing feedback starts the next numbered draft. Review decisions record the exact revision and version.
3. In **Releases**, open the chapter and select an approved revision. Only administrators can change this selection. Selecting a replacement leaves the live text unchanged. A later submission or approval does not replace the selection.
4. Use **Publish** for a first release or **Apply correction** to change the live text. A first release checks for gaps or duplicate serials from the first stored position through the target and stops at earlier unpublished chapters. Corrections preserve the first release timestamp and current access. Publishing refreshes the reader, adjacent chapter links, listings, feeds and sitemap. Source references remain private. The Markdown renderer sanitizes new output and drops raw HTML.
5. See [ordered releases and timed access](../releases/README.md) to schedule a selected revision, configure the minute job and monitor catch-up.

## Verify the first production administrator

Perform this once at cutover with the approved project owner. **Keep `npm run auth:admin` for development only.** Its project guard must stay in place.

1. Verify the project reference and database host against the planned destination. Confirm the fresh target has completed the import, its backup is recoverable, and no existing profile has role `ADMIN`. Stop and reconcile any unexpected administrator.
2. Have the designated administrator register normally, confirm their email and sign in. Independently verify their identity with the owner and record their Supabase UUID from Auth. Confirm the same UUID and email appear on exactly one member profile.
3. In the destination SQL console, replace both placeholders below. Run through `RETURNING` as one transaction. Check that the returned row is exactly the approved UUID, email and role. Commit only that one verified change. Roll back on zero rows, a mismatch or any error. Use a database client that keeps the transaction open for review.

```sql
BEGIN;
LOCK TABLE public."Profile" IN SHARE ROW EXCLUSIVE MODE;
UPDATE public."Profile" p
SET role = 'ADMIN', "updatedAt" = now()
FROM auth.users u
WHERE u.id = '<verified-uuid>'::uuid
  AND u.email_confirmed_at IS NOT NULL
  AND lower(u.email) = lower('<verified-email>')
  AND p.id = u.id::text AND lower(p.email) = lower(u.email)
  AND p.role = 'MEMBER'
  AND NOT EXISTS (SELECT FROM public."Profile" WHERE role = 'ADMIN')
RETURNING p.id, p.email, p.role;
-- After inspecting the result, run COMMIT or ROLLBACK in this session.
```

4. Record who authorized and performed the change, the project reference, UUID and time. Clear the cached `v4:<Supabase URL>:<Vercel environment>:role:<uuid>` entry. Have the administrator sign out and back in and open `/admin/team` and `/translate`. Verify a separate member cannot reach either page. If the wrong account was promoted, demote that exact UUID immediately, clear the cache, end its sessions and review any grants it issued.

## Repeat the checks

Use a disposable local project with Mailpit enabled, the synthetic novel 17 fixture and no real accounts. Follow the [CI job](../../.github/workflows/nextjs-build.yml) for the exact service list, local publishable key and server environment. Leave `mailpit` out of the exclusion list used by the standalone content rehearsal. Set `V4_REHEARSAL_URL` as in that guide. Never attach these tests to a shared project.

- `npm run test:team` exercises SQL scope checks, new identities, duplicate acceptance, expiration, revocation, conflicting saves, independent review, change requests, admin self-approval, release ordering and live corrections.
- `npx playwright-core install chromium --only-shell` installs the test browser. Build and start Next.js on port 3000 with the same local database, Supabase on port 54321 and Mailpit on 54324. Set the same disposable `RELEASE_CRON_SECRET` in the server and test shells, with `DISCORD_WEBHOOK_URL` empty. Run `npm run test:accounts` from another terminal. It creates disposable accounts, follows local confirmation and recovery links, checks the mobile admin page, accepts an invitation, compares conflicting edits, replaces a selected revision, verifies a correction with the reader cache warm, retries after revocation and tests comment moderation.
- Repeat the browser check with and without a dedicated test Upstash endpoint. Revoking the assignment must leave the last saved content intact. Keep test credentials out of the project files.
