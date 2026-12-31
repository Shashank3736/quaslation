# Quaslation

![Version](https://img.shields.io/badge/version-4.0.0-blue)

Evidence-based technical overview and setup guide for the Quaslation web application.

**4.0.0 is a release candidate.** The [generated catalog rehearsal](scripts/migrate/v4/README.md#rehearse-at-catalog-scale) passed locally. Review the [launch gates and rollback procedure](scripts/releases/launch-v4.md) before any deployment.

For v4, see [team access and revision review](scripts/auth/README.md) and [scheduled publishing, early access and release operations](scripts/releases/README.md). The latter includes the separate Supabase Cron activation step.

- Version: 4.0.0 from [package.json](package.json)
- Maturity: Active development with semantic versioning and detailed changelog entries ([CHANGELOG.md](CHANGELOG.md))
- CI: GitHub Actions build workflow present ([.github/workflows/nextjs-build.yml](.github/workflows/nextjs-build.yml))
- v4 translation workspaces and provider configuration are documented in [scripts/translation/README.md](scripts/translation/README.md)

## Table of Contents
- [Project description](#project-description)
- [Key features and where they live](#key-features-and-where-they-live)
- [Architecture overview](#architecture-overview)
- [Architecture diagram](#architecture-diagram)
- [Data model](#data-model)
- [Entity relationships](#entity-relationships)
- [Setup and local development](#setup-and-local-development)
- [Production and deployment](#production-and-deployment)
- [CLI tools](#cli-tools)
- [Environment variables](#environment-variables)
- [Testing, linting, and type checking](#testing-linting-and-type-checking)
- [CI/CD](#cicd)
- [Observability and analytics](#observability-and-analytics)
- [Security](#security)
- [Performance and scalability](#performance-and-scalability)
- [Roadmap and known limitations](#roadmap-and-known-limitations)
- [Contributing](#contributing)
- [License and contact](#license-and-contact)
- [Differentiators at a glance](#differentiators-at-a-glance)

## Project description
Quaslation is a Next.js App Router application for publishing high-quality fan translations of Asian web novels. It provides a reader UX with native commenting, RSS feed, SEO utilities, an admin surface for managing novels and chapters with moderation tools, and CLIs to fetch, translate, and import content into PostgreSQL via Drizzle ORM.

## Key features and where they live
- Reader experience and site pages
  - Home and marketing: [page.tsx](src/app/(main)/page.tsx)
  - Novels and listing: [page.tsx](src/app/(main)/novels/page.tsx)
  - Novel details: [page.tsx](src/app/(main)/novels/[slug]/page.tsx)
  - Chapter reading: [page.tsx](src/app/(main)/novels/[slug]/[chapter]/page.tsx)
  - MDX content pages: [about/page.mdx](src/app/(main)/(mdx)/about/page.mdx), [privacy/page.mdx](src/app/(main)/(mdx)/privacy/page.mdx), [terms-of-service/page.mdx](src/app/(main)/(mdx)/terms-of-service/page.mdx)
  - Navigation and layout: [RootLayout()](src/app/layout.tsx#L31), [Navbar()](src/app/_components/navbar.tsx#L23)
- Comments system
  - Comment API endpoints: [route.ts](src/app/api/comments/route.ts)
  - Comment components: [comment-section.tsx](src/components/shared/comments/comment-section.tsx), [comment-list.tsx](src/components/shared/comments/comment-list.tsx), [comment-item.tsx](src/components/shared/comments/comment-item.tsx), [comment-form.tsx](src/components/shared/comments/comment-form.tsx)
  - Comment database schema: Comment table in [schema.ts](src/lib/db/schema.ts) with novelId, userId, content, isHidden, isEdited fields
- Feeds and SEO
  - Static sitemap: [sitemap()](src/app/sitemap.ts#L3)
  - RSS feed with ISR and tag-based revalidation: [GET()](src/app/rss.xml/route.ts#L47)
- API routes
  - Comments API: [route.ts](src/app/api/comments/route.ts) - GET endpoint with role-based filtering and profile enrichment
  - User management: [src/app/api/users](src/app/api/users)
- Authentication and session
  - Supabase Auth email/password integration with cookie sessions refreshed in [proxy.ts](src/proxy.ts)
  - Sign in/up, password reset, and auth callback routes under [src/app/auth](src/app/auth); profile management at `/user-profile`
- Admin application
  - Team invitations and access history at [admin/team](src/app/admin/team/page.tsx)
  - Admin index: [page.tsx](src/app/admin/page.tsx)
  - [Revision and release workflow](scripts/auth/README.md#chapter-revisions-and-release-selection) for drafts, independent review, approval and corrections
  - Chapters admin: [page.tsx](src/app/admin/chapters/page.tsx)
  - Novel admin: [page.tsx](src/app/admin/novel/page.tsx)
  - Create/edit flows under [src/app/admin](src/app/admin)
- Community
  - Chapter discussions with replies, spoiler labels, reactions, reports and moderator history
  - Reader ratings, reviews, favorites and privacy-controlled profiles
  - Discord join/support UI: [join-discord.tsx](src/components/shared/join-discord.tsx)
- Analytics and ads
  - Vercel Analytics and Google Analytics: [RootLayout()](src/app/layout.tsx#L31)
  - Google AdSense injection: [google-adsense.tsx](src/components/system/google-adsense.tsx) and [layout.tsx](src/app/(main)/layout.tsx)
- Translation tooling
  - Gemini-based translation and uploader: [scripts/gemini/README.md](scripts/gemini/README.md), [main.ts](scripts/gemini/main.ts), [upload.ts](scripts/gemini/upload.ts)
  - Kakuyomu fetcher and Gradio-based translator: [scripts/translation/README.md](scripts/translation/README.md), [kakuyomu-fetch.ts](scripts/translation/kakuyomu-fetch.ts), [translate.ts](scripts/translation/translate.ts)
- Database access layer (Drizzle ORM)
  - Schema and relations: [schema.ts](src/lib/db/schema.ts), [relations.ts](src/lib/db/relations.ts)
  - Runtime db instance: [index.ts](src/lib/db/index.ts)
  - Composable queries: [query.ts](src/lib/db/query.ts) including [getReleases()](src/lib/db/query.ts#L6), [getNovelBySlug()](src/lib/db/query.ts#L56), [getChapterBySlug()](src/lib/db/query.ts#L90), [getUserRole()](src/lib/db/query.ts#L268)

## Architecture overview
- Platform and frameworks
  - Next.js 16.5 App Router with React 19.3, TypeScript 7.1, and Tailwind CSS 4
  - Styling: Tailwind CSS 4 (CSS-first theme in `src/app/_css/globals.css`) with typography plugin and animations
  - UI primitives: Radix UI and components under [src/components/ui](src/components/ui)
- Persistence and ORM
  - Supabase PostgreSQL with Drizzle ORM; schema in [schema.ts](src/lib/db/schema.ts) and relations in [relations.ts](src/lib/db/relations.ts)
  - Runtime driver uses `postgres` via [index.ts](src/lib/db/index.ts) with verified Supabase TLS; migration tooling via drizzle-kit configured in [drizzle.config.ts](drizzle.config.ts)
- Authentication and authorization
  - Supabase Auth (email/password) with cookie sessions via `@supabase/ssr`; browser/server helpers in [src/lib/supabase](src/lib/supabase)
  - Public profiles and roles are stored in `Profile` (enum Role: ADMIN, SUBSCRIBER, MEMBER); an `auth.users` trigger keeps profiles in sync
  - [Team access](scripts/auth/README.md) covers verified invitations, per-novel assignments, moderation and initial administrator verification. [The proxy](src/proxy.ts) protects workspace navigation and server actions check current grants.
- API layer
  - REST API routes under [src/app/api](src/app/api) for comments and user profiles
  - Comment and public profile responses share a privacy-filtered projection; account IDs, email addresses and private profile sections are omitted
- Caching and content delivery
  - Next ISR and tag-based invalidation on RSS route via unstable_cache in [GET()](src/app/rss.xml/route.ts#L47)
  - Client router cache reuse tuned via experimental.staleTimes in [next.config.mjs](next.config.mjs)
- Community features
  - Native comment system with moderation capabilities
  - Discord webhooks for contact/support: [actions.ts](src/app/(main)/contact/actions.ts)
- Analytics and monetization
  - Vercel Analytics and Google Analytics in [RootLayout()](src/app/layout.tsx#L31)
  - Google AdSense in [layout.tsx](src/app/(main)/layout.tsx)

## Architecture diagram
```mermaid
flowchart LR
  Browser -->|HTTP| NextApp[Next App Router]
  NextApp -->|Auth| SupabaseAuth[Supabase Auth]
  NextApp -->|ORM| Drizzle[Drizzle ORM]
  Drizzle -->|SQL| Postgres[PostgreSQL]
  NextApp -->|Analytics| VercelAnalytics[Vercel Analytics]
  NextApp -->|GA| GoogleAnalytics[Google Analytics]
  NextApp -->|Webhook| Discord[Discord Webhook]
  Tools[CLI Tools] -->|Import| Postgres
  Tools -->|HTTP| Gradio[Gradio API]
  Tools -->|API| Gemini[Gemini API]
```

## Data model
Primary entities defined in [schema.ts](src/lib/db/schema.ts):
- Profile: id (PK, Supabase auth user ID), email, username, name fields, avatar URL, role (enum: ADMIN/SUBSCRIBER/MEMBER)
- RichText: text, html, markdown
- Novel: slug, title, thumbnail, timestamps, richTextId (unique)
- Volume: number, title, novelId, timestamps
- Chapter: premium, slug, novelId, volumeId, serial, number, title, timestamps, richTextId
- Comment: id, content, novelId, userId, isHidden, isEdited, timestamps
Notable constraints:
- Unique Novel.slug/title; unique Novel.richTextId link
- Volume unique on novelId+number
- Chapter unique on novelId+serial and volumeId+number; index on premium
- Comment indexed on novelId, userId, and createdAt; cascading deletes on novel/user removal

## Entity relationships
```mermaid
erDiagram
  NOVEL ||--o{ VOLUME : has
  NOVEL ||--o{ CHAPTER : has
  NOVEL ||--o{ COMMENT : receives
  VOLUME ||--o{ CHAPTER : groups
  RICH_TEXT ||--|| NOVEL : describes
  RICH_TEXT ||--|| CHAPTER : content
  PROFILE ||--o{ COMMENT : writes
```

## Database structure and connections
```mermaid
erDiagram
  PROFILE {
    TEXT id PK
    TEXT email
    TEXT username
    ENUM role
  }

  RICH_TEXT {
    INT id PK
    TEXT text
    TEXT html
    TEXT markdown
  }

  NOVEL {
    INT id PK
    TEXT slug
    TEXT title
    TEXT thumbnail
    TIMESTAMP createdAt
    TIMESTAMP publishedAt
    TIMESTAMP updatedAt
    INT richTextId FK
  }

  VOLUME {
    INT id PK
    DOUBLE number
    TEXT title
    TIMESTAMP createdAt
    TIMESTAMP publishedAt
    TIMESTAMP updatedAt
    INT novelId FK
  }

  CHAPTER {
    INT id PK
    BOOLEAN premium
    TEXT slug
    INT novelId FK
    INT volumeId FK
    INT serial
    DOUBLE number
    TEXT title
    TIMESTAMP createdAt
    TIMESTAMP publishedAt
    TIMESTAMP updatedAt
    INT richTextId FK
  }

  COMMENT {
    INT id PK
    TEXT content
    INT novelId FK
    TEXT userId FK
    BOOLEAN isHidden
    BOOLEAN isEdited
    TIMESTAMP createdAt
    TIMESTAMP updatedAt
  }

  NOVEL ||--o{ VOLUME : contains
  NOVEL ||--o{ CHAPTER : contains
  NOVEL ||--o{ COMMENT : receives
  VOLUME ||--o{ CHAPTER : groups
  RICH_TEXT ||--|| NOVEL : describes
  RICH_TEXT ||--|| CHAPTER : content
  PROFILE ||--o{ COMMENT : writes
```

## Setup and local development
The development workflow uses a dedicated Supabase cloud project. Docker is not required.

Prerequisites
- Node.js 26.x (`.node-version` pins 26.13.1; `engines.node` requires `26.x`; CI reads `.node-version`). A `.node-version` file is included for `fnm`; run `fnm use` before npm commands.
- Supabase CLI (`supabase --version`)
- Access to a dedicated Supabase development project (do not point local development at production)

1. Install dependencies
   - ```bash
     npm ci
     ```
2. Create `.env.local` from [.env.example](.env.example)
   - Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the development project's API keys.
   - Set `POSTGRES_URL` to the transaction pooler URL (port `6543`).
   - Set `DIRECT_URL` to the session pooler URL (port `5432`) with `?sslmode=verify-full&sslrootcert=./certs/prod-ca-2021.crt`.
   - Set `DEVELOPMENT_SUPABASE_PROJECT_REF` to the development project ref.
   - Set `SOURCE_SUPABASE_PROJECT_REF` if you will copy production content into development.
   - The CA certificate in [certs/prod-ca-2021.crt](certs/prod-ca-2021.crt) is Supabase's public root certificate; `src/lib/db/supabase-ca.ts` embeds the same certificate for the runtime connection. TLS verification stays enabled.
3. Link the development project (one-time)
   - ```bash
     supabase login
     supabase link --project-ref <development-project-ref>
     ```
   - Optional: `supabase config push` applies `supabase/config.jsonc` (site URL and callback URLs) to the linked development project. Review `supabase config diff` first.
4. Apply database migrations
   - ```bash
     npm run db:migrate
     ```
   - This applies the Drizzle migrations in `src/lib/db/`, including profiles, RLS, and comments/auth integration.
5. Copy production reading content (optional, development database must be empty)
   - ```bash
     npm run db:copy-content
     ```
   - Exports only `RichText`, `Novel`, `Volume`, and `Chapter` from `SOURCE_SUPABASE_PROJECT_REF` using read-only Supabase CLI queries, imports them in dependency order into `DIRECT_URL`, preserves IDs/foreign keys, resets sequences, and verifies row counts and content hashes. Users, comments, bookmarks, and auth credentials are never copied. The script refuses a non-empty target and verifies that the target belongs to `DEVELOPMENT_SUPABASE_PROJECT_REF`.
6. Create a local admin account (one-time)
   - ```bash
     SUPABASE_SERVICE_ROLE_KEY=<development-service-role-key> npm run auth:admin -- --email you@example.com --password '<strong-password>'
     ```
   - `SUPABASE_SERVICE_ROLE_KEY` is script-only and must never be exposed as a `NEXT_PUBLIC_*` variable.
   - The script creates a confirmed Supabase Auth user and sets their `Profile.role` to `ADMIN`.
7. Run locally
   - ```bash
     npm run dev
     ```
   - Auth URLs used by the app: `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/reset-password`, and `/auth/callback`.
   - For email confirmation and password reset emails to land back in the app, the Supabase development project's Site URL should be `http://localhost:3000` and its Redirect URLs should include `http://localhost:3000/auth/callback` (already represented in [supabase/config.jsonc](supabase/config.jsonc)).

Database schema and migration commands
- Generate SQL after editing [schema.ts](src/lib/db/schema.ts):
  ```bash
  npm run db:generate
  ```
- Apply migrations:
  ```bash
  npm run db:migrate
  ```
- Explore data:
  ```bash
  npm run db:studio
  ```
- Do not use `db:push` for changes that should be tracked in migration files.

## Production and deployment
- Runtime DB access uses `postgres` via [index.ts](src/lib/db/index.ts) with verified TLS against Supabase. `@vercel/analytics` is enabled.
- Runtime: Vercel selects Node.js 26 from `engines.node` in [package.json](package.json). CI uses the exact `.node-version` patch release.
- Set `POSTGRES_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the deployment environment. Keep `.env.local` and all server secrets out of version control.
- Images remotePatterns whitelist Supabase-hosted images in [next.config.mjs](next.config.mjs).
- For v4, apply migrations to an empty, isolated target. Running [0006_supabase_auth_profiles.sql](src/lib/db/0006_supabase_auth_profiles.sql) in place would carry Clerk identifiers into `Profile`. Follow the [v4 migration rehearsal](scripts/migrate/v4/README.md) to copy one novel or the [full catalog](scripts/releases/launch-v4.md#rehearse-the-final-copy) and anonymous discussion while starting Supabase Auth fresh.

## Catalog and discovery
- Admins maintain original and alternate titles, source links, credits, language, work type, year, independent original/translation statuses, known chapter totals, shared genres/tags/warnings, and ordered staff picks from each novel form.
- `/novels` searches titles and aliases, credits, and terms; it filters by genre, tag, and translation status. Public progress counts only unlocked chapters. A blank total means unknown; zero is retained as a known value.
- Recommendation requests are private and uncached. Guest discovery history stays in browser storage; signed-in recommendations use the reader's favorites, follows, and public ratings. Staff picks and recent releases give sparse profiles a useful starting point.
- Continue reading appears on the landing page, latest releases, novel details and `/library`. Recommendations use the current account’s reading history or local guest interests. Individual positions and activity stay private.

### Reading and the library

Apply [migration 0016](src/lib/db/0016_reader_library.sql) with `npm run db:migrate` on the intended v4 database before deploying. It adds four tables with row-level security for saved novels, preferences, one position per novel and distinct chapters read. Existing follows, favorites and notifications remain separate.

- Choose a font, size, line height, paragraph spacing, column width and theme in the reader. Use the left and right arrow keys for chapter navigation outside forms and settings. Esc closes settings. Fullscreen falls back to a distraction-free reading view where the browser lacks fullscreen support.
- Guest progress stays in browser storage. In **Library**, review guest saves and explicitly import individual positions after signing in. The account position wins unless the reader selects **Replace with guest position**. Imported positions leave guest storage. Settings sync separately for members.
- Positions refer to a passage in the published revision. Matching text survives layout changes and insertions. Missing or ambiguous passages reopen at the start with a notice. Earlier chapters and paragraphs leave the main position intact until **Continue from here** is selected.
- Only visible chapter content can advance progress. Private activity counts distinct chapters with a reading interaction or five seconds of focused reading. Imports and previews do not count. Concurrent edits to a position or preferences require the stale device to reload.
- Run `npm run test:reading` against the disposable [migration fixture](scripts/migrate/v4/README.md) after `npm run db:rehearse`.


## CLI tools
Gemini translation toolkit
- Guide: [scripts/gemini/README.md](scripts/gemini/README.md)
- Translate with concurrency and resume:
  - ```bash
    npx tsx scripts/gemini/main.ts --volume all --concurrency 2
    ```
- Upload translated markdown to DB:
  - ```bash
    npx tsx scripts/gemini/upload.ts --novel-id 17 --verbose
    ```

Kakuyomu fetcher and Gradio translator
- Guide: [scripts/translation/README.md](scripts/translation/README.md)
- Fetch chapters:
  - ```bash
    npx tsx scripts/translation/kakuyomu-fetch.ts --url https://kakuyomu.jp/works/16818093090655323692 --out scripts/output/translation
    ```
- Translate with resume/skip:
  - ```bash
    npx tsx scripts/translation/translate.ts --baseDir scripts/output/translation --work 16818093090655323692 --concurrency 2
    ```

## Environment variables
Defined in [.env.example](.env.example) and referenced in code
- Supabase Auth (browser/server)
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `NEXT_PUBLIC_SITE_URL` (default `http://localhost:3000`)
- PostgreSQL
  - `POSTGRES_URL` - runtime transaction pooler connection (port 6543); falls back to `DIRECT_URL` if unset
  - `DIRECT_URL` - migration/session pooler connection (port 5432)
  - `SUPABASE_CA_CERT` - optional PEM override; otherwise the bundled Supabase public CA in [certs/prod-ca-2021.crt](certs/prod-ca-2021.crt) / [src/lib/db/supabase-ca.ts](src/lib/db/supabase-ca.ts) is used
- Development content copy and admin bootstrap
  - `SOURCE_SUPABASE_PROJECT_REF` - read-only source project ref for `npm run db:copy-content`
  - `DEVELOPMENT_SUPABASE_PROJECT_REF` - target project ref guard for copy/admin scripts
  - `SUPABASE_SERVICE_ROLE_KEY` - optional script-only key for `npm run auth:admin`; never expose with `NEXT_PUBLIC_`
- Analytics and ads
  - `NEXT_PUBLIC_GOOGLE_ANALYTICS_ID`, `NEXT_PUBLIC_GOOGLE_ADSENSE_ID`
- Community and support
  - `DISCORD_WEBHOOK_URL`, `DISCORD_WEBHOOK_SUPPORT_URL`
  - `RELEASE_CRON_SECRET` for the protected v4 release job
- Caching (optional)
  - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` - Upstash Redis cache for role lookups; legacy `KV_REST_API_URL`/`KV_REST_API_TOKEN` names are also accepted. Falls back to direct DB queries when unset
- AI integrations
  - `GEMINI_API_KEY` used by `scripts/gemini/main.ts`
  - `GRADIO_API_URL` used by translation helpers and admin translate actions

## Testing, linting, and type checking
- See the [account test guide](scripts/auth/README.md) for `npm run test:team` and `npm run test:accounts`. Both require disposable local data.
- Run `npm run db:rehearse` against a [disposable local target](scripts/migrate/v4/README.md) for the Node integration tests. CI runs these against local Supabase separately from the PostgreSQL build job.
- Linting: ESLint via Next config; run 
  ```bash
  npm run lint
  ```
- Type checking: run 
  ```bash
  npx tsc --noEmit
  ```

## CI/CD
- Verification in GitHub Actions: [.github/workflows/nextjs-build.yml](.github/workflows/nextjs-build.yml) uses Node 26, restores the Next cache, and runs lint, type-check, a database schema push, and the production build.
- No coverage or deploy workflows present in repo; badges intentionally omitted.

## Observability and analytics
- Vercel Analytics initialized in [RootLayout()](src/app/layout.tsx#L31)
- Optional Google Analytics via NEXT_PUBLIC_GOOGLE_ANALYTICS_ID

## Security
- Authentication via Supabase Auth (email/password) with HTTP-only cookie sessions; protected routes are enforced in [src/proxy.ts](src/proxy.ts)
- Role model for users via enum Role in [schema.ts](src/lib/db/schema.ts)
- Premium content gating via Chapter.premium and indexed access patterns in [schema.ts](src/lib/db/schema.ts) and queries like [getReleases()](src/lib/db/query.ts#L6)
- Webhooks to Discord for support requests [actions.ts](src/app/(main)/contact/actions.ts)
- Secrets via environment variables; ensure .env.local is not committed

## Performance and scalability
- Query design leverages indices and joins in [query.ts](src/lib/db/query.ts)
- Cached feed generation via ISR and unstable_cache [GET()](src/app/rss.xml/route.ts#L47)
- Client router cache reuse via staleTimes in [next.config.mjs](next.config.mjs)
- Pagination and limits applied in [getReleases()](src/lib/db/query.ts#L6), [getChapters()](src/lib/db/query.ts#L188)

## Roadmap and known limitations
- Add automated tests and coverage reporting. TODO
- Add deploy workflow (Vercel or other) and optional status badges. TODO
- Containerization and dev database bootstrap scripts. TODO
- Observability beyond analytics: structured logging and tracing. TODO

## Contributing
- This repository is currently source-available; external contributions are not accepted.
- Code quality: run lint and type-check before changes.
- For translation tool contributions, see [scripts/gemini/README.md](scripts/gemini/README.md) and [scripts/translation/README.md](scripts/translation/README.md)

## License and contact
- Treat as source-available; do not redistribute without permission.
- Maintainer contact: shreyashr267@gmail.com

## Differentiators at a glance
- End-to-end pipeline for novel translation: fetch, translate (Gemini or Gradio), and upload to DB, documented under [scripts](scripts)
- Clean, type-safe data access with Drizzle and explicit schema [schema.ts](src/lib/db/schema.ts)
- Production-aware caching and SEO with RSS + sitemap [GET()](src/app/rss.xml/route.ts#L47), [sitemap()](src/app/sitemap.ts#L3)
- Native comment system with admin moderation and Supabase Auth profile integration
