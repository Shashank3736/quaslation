# AGENTS.md

Guidance for AI coding agents working in this repo. Compact, verified against the code as of 2026-12.

## Project

Next.js 16 App Router site (React 19, TypeScript, Node 20 per CI) for publishing fan-translated web novels. Clerk auth, PostgreSQL via Drizzle ORM, Tailwind + shadcn/ui, deployed on Vercel. Import alias `@/*` → `src/*`.

## Verification (there are no tests)

No test runner is configured — not Jest, not Playwright, despite what some docs claim. Verify with:

```bash
npm run lint        # ESLint 9 flat config
npx tsc --noEmit    # no package.json script exists for this; run directly
npm run build       # what CI runs
```

CI (`.github/workflows/nextjs-build.yml`) runs `npm ci && npm run build` on PR **open/reopen only** (not on new pushes to an open PR) and on pushes to `main` — but the default branch is `master`, so effectively only PR creation gets checked.

## Docs drift — trust executable sources

- `docs/` is design/planning material and drifts from reality: `docs/12-development-workflow.md` describes Jest, Playwright, Prettier, a `type-check` script, `next dev --turbo`, and a seed script that do not exist.
- `scripts/migrate/README.md` references npm scripts (`db:import`, `db:migrate:full`) that were never added; only `db:export` and `db:verify` exist.
- When docs and `package.json`/code disagree, the code wins. `README.md` is the most accurate prose doc.

## Environment

- `cp .env.example .env.local`. Required: Clerk keys, `DIRECT_URL` (Postgres).
- Runtime DB (`src/lib/db/index.ts`) uses `POSTGRES_URL || DIRECT_URL` and throws if neither is set. drizzle-kit reads only `DIRECT_URL` (loaded from `.env.local` by `drizzle.config.ts`).
- Optional: Vercel KV (`KV_REST_API_URL` / `KV_REST_API_TOKEN`) enables role caching; without it the cache silently falls back to direct DB queries.
- Script-only keys: `GEMINI_API_KEY` (gemini pipeline), `GRADIO_API_URL` (translation pipeline).

## Database (Drizzle)

- Schema: `src/lib/db/schema.ts`. Migrations are committed SQL files in `src/lib/db/` (plus `meta/` snapshots).
- Workflow: edit schema → `npm run db:generate` → review generated SQL → `npm run db:migrate` → commit the generated files. Avoid `db:push` unless you intentionally want to bypass migration files.
- Quirk: the `user.clerkId` column stores the user's **email**, not a Clerk ID — role lookups query by email (`src/lib/auth/role-cache.ts`).

## Conventions that bite

- **Cache tags**: DB reads go through `src/lib/db/query.ts` wrapped in `createCachedQuery` (`src/lib/cache.ts`) with `CACHE_TAGS`. Every mutation must `revalidateTag` with exactly matching tags — a mismatched tag caused a real stale-UI bug (CHANGELOG 3.0.2). Wire tags on both the query and the mutation side.
- **Route protection is centralized**: `src/proxy.ts` (Next 16's middleware — the file was deliberately renamed from `middleware.ts`; do not recreate the old name) guards `/admin(.*)` and `/translate` and requires role `ADMIN`. Pages do not re-check permissions.
- Layout: `src/app/(main)` public site, `src/app/admin` admin surface, `src/app/auth` Clerk sign-in/up, `src/app/api` REST routes. Server actions live in `src/lib/actions/` and co-located `actions.ts` files.
- shadcn/ui is configured via `components.json`, but its `tailwind.css` path (`src/app/globals.css`) is wrong — global CSS actually lives at `src/app/_css/globals.css` (imported in `src/app/layout.tsx`). Fix paths manually after the CLI writes to the wrong location.
- External image hosts must be whitelisted in `next.config.mjs` `images.remotePatterns` or builds fail on `next/image`.

## CLI tools (run via tsx, not npm scripts)

Output lands under `scripts/output/` (gitignored), with `.progress.json` files enabling resume/skip on re-runs.

- Gemini translate + upload (needs `GEMINI_API_KEY`; novel/volume source URLs are hardcoded in `scripts/gemini/data.ts`; details in `scripts/gemini/README.md`):
  ```bash
  npx tsx scripts/gemini/main.ts --volume all --concurrency 2
  npx tsx scripts/gemini/upload.ts --novel-id 17 --verbose
  ```
- Kakuyomu fetch + Gradio translate (needs `GRADIO_API_URL`; details in `scripts/translation/README.md`):
  ```bash
  npx tsx scripts/translation/kakuyomu-fetch.ts --url <work-url> --out scripts/output/translation
  npx tsx scripts/translation/translate.ts --baseDir scripts/output/translation --work <work-id>
  ```

## Git / releases

- Default branch is `master`; `development` is the integration branch. Feature branches use `feat/*`, `v<major>.x/*` style names.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `chore(scope):`).
- Releases bump `version` in `package.json` and add a Keep-a-Changelog entry to `CHANGELOG.md`.
