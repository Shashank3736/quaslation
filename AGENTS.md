# AGENTS.md

Guidance for AI coding agents working in this repo. Compact, verified against the code as of 2026-12.

## Project

Next.js 16 App Router site (React 19.3, TypeScript 7.1, Node 26 per `.node-version` and `engines`) for publishing fan-translated web novels. Supabase Auth, PostgreSQL via Drizzle ORM, Tailwind CSS 4 + shadcn/ui, deployed on Vercel. Import alias `@/*` → `src/*`.

## Verification (there are no tests)

No test runner is configured — not Jest, not Playwright, despite what some docs claim. Verify with:

```bash
npm run lint        # ESLint 10 flat config
npx tsc --noEmit    # no package.json script exists for this; run directly
npm run build       # what CI runs
```

CI (`.github/workflows/nextjs-build.yml`) runs lint, type-check, and build on PR open/reopen/synchronize and on pushes to `master`. GitHub Actions provisions PostgreSQL from `postgres:15` and uses the Node version pinned in `.node-version`.

## Docs drift — trust executable sources

- `docs/` is design/planning material and drifts from reality: `docs/12-development-workflow.md` describes Jest, Playwright, Prettier, a `type-check` script, `next dev --turbo`, and a seed script that do not exist.
- `scripts/migrate/README.md` references npm scripts (`db:import`, `db:migrate:full`) that were never added; only `db:export` and `db:verify` exist.
- When docs and `package.json`/code disagree, the code wins. `README.md` is the most accurate prose doc.

## Environment

- `cp .env.example .env.local`. Required: Supabase URL/publishable key, `DIRECT_URL` (Postgres).
- Runtime DB (`src/lib/db/index.ts`) uses `POSTGRES_URL || DIRECT_URL` and throws if neither is set. drizzle-kit reads only `DIRECT_URL` (loaded from `.env.local` by `drizzle.config.ts`).
- Optional: Upstash Redis (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, with legacy `KV_REST_API_URL` / `KV_REST_API_TOKEN` fallback) enables role caching; without it the cache silently falls back to direct DB queries.
- Script-only keys: `GEMINI_API_KEY` (gemini pipeline), `GRADIO_API_URL` (translation pipeline).

## Database (Drizzle)

- Schema: `src/lib/db/schema.ts`. Migrations are committed SQL files in `src/lib/db/` (plus `meta/` snapshots).
- Workflow: edit schema → `npm run db:generate` → review generated SQL → `npm run db:migrate` → commit the generated files. Avoid `db:push` unless you intentionally want to bypass migration files.
- Roles live on `Profile.role`, keyed by the Supabase Auth user ID (`Profile.id`). Role lookups and cache invalidation go through `src/lib/auth/role-cache.ts`.

## Conventions that bite

- **Cache tags**: DB reads go through `src/lib/db/query.ts` wrapped in `createCachedQuery` (`src/lib/cache.ts`) with `CACHE_TAGS`. Every mutation must `revalidateTag` with exactly matching tags — a mismatched tag caused a real stale-UI bug (CHANGELOG 3.0.2). Wire tags on both the query and the mutation side.
- **Route protection is centralized**: `src/proxy.ts` (Next 16's middleware — the file was deliberately renamed from `middleware.ts`; do not recreate the old name) guards `/admin(.*)` and `/translate` and requires role `ADMIN`. Pages do not re-check permissions.
- Layout: `src/app/(main)` public site, `src/app/admin` admin surface, `src/app/auth` Supabase sign-in/up, `src/app/api` REST routes. Server actions live in `src/lib/actions/` and co-located `actions.ts` files.
- Tailwind CSS 4 is configured CSS-first in `src/app/_css/globals.css` (imported in `src/app/layout.tsx`); there is no `tailwind.config.ts`. shadcn/ui reads the same CSS path and theme variables from `components.json`.
- TypeScript runs side-by-side using the official compatibility layout: `@typescript/native` aliases `typescript@7.1.2` and provides `tsc`, while the `typescript` dependency aliases `@typescript/typescript6` for `typescript-eslint` (which still requires the TS 6 API). Keep both aliases; use `npx tsc` for TS 7 and `npx tsc6` for the TS 6 API compiler.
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

- Work only on the `v4` branch. Do not create feature branches, switch to `master`/`development`, or create worktrees on another branch unless the user explicitly instructs otherwise.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `chore(scope):`).
- Releases bump `version` in `package.json` and add a Keep-a-Changelog entry to `CHANGELOG.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
