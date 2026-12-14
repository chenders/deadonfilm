# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Dead on Film is a web application that tracks deceased actors across movies and TV shows. It combines TMDB data with AI-powered death enrichment to provide mortality statistics, cause of death details, discovery pages, and an admin dashboard. The database contains over half a million actors across well over a hundred thousand movies and TV shows.

## Common Commands

### Development
- `npm run dev` - Start Docker (DB + Redis), frontend (Vite on :5173), and backend (tsx watch on :8080)
- `npm run dev:frontend` - Vite dev server only
- `npm run dev:server` - Backend only (tsx watch)
- `npm run dev:stop` - Stop Docker containers

### Build
- `npm run build` - TypeScript check + Vite production build
- `npm run build:server` - Server TypeScript compilation (output: `server/dist/`)
- `npm run build:all` - Both frontend and server builds

### Testing
- `npm test` - Vitest (unit/integration)
- `npm run test:coverage` - Vitest with coverage
- `npm run test:e2e` - Playwright end-to-end tests
- `npm run test:all` - Vitest + Playwright

### Code Quality
- `npm run lint` - ESLint
- `npm run format` - Prettier (write)
- `npm run format:check` - Prettier (check only)
- `npm run type-check` - TypeScript without emit

### Database
- `cd server && npm run migrate:up` - Run pending migrations
- `cd server && npm run migrate:down` - Rollback last migration
- `cd server && npm run migrate:create -- migration-name` - Create new migration

## Architecture

### Backend (Node.js/Express/TypeScript)
- **Entry point**: `server/src/index.ts`
- **Worker**: `server/src/worker.ts` (BullMQ job processor)
- **Database**: PostgreSQL 16 via `pg` (raw SQL, no ORM). Connection: `DATABASE_URL`
- **Caching**: Redis 7 via `ioredis`. Connection: `REDIS_URL`
- **Job queue**: BullMQ on separate Redis instance. Connection: `REDIS_JOBS_URL`
- **Routes**: `server/src/routes/` (public API) and `server/src/routes/admin/` (authenticated)
- **Library modules**: `server/src/lib/` — database queries, death sources, biography sources, shared concurrency utilities, jobs, mortality stats, entity linker, Claude batch API
- **Scripts**: `server/scripts/` — seeding, backfilling, enrichment, sync, monitoring (most use Commander.js)
- **Migrations**: `server/migrations/*.{cjs,js}` (node-pg-migrate)
- **Logging**: Pino
- **Monitoring**: New Relic APM

### Frontend (React 18/TypeScript/Vite)
- **Entry point**: `src/main.tsx`
- **Routing**: React Router 6 (`src/App.tsx`)
- **Data fetching**: TanStack Query (React Query) — server-side Redis handles caching, client uses `staleTime: 0`
- **Styling**: Tailwind CSS 3 with CSS custom properties for theming (dark mode via `class` strategy)
- **Fonts**: Playfair Display (headings), Inter (body)
- **Build output**: `dist/`
- **Path alias**: `@/*` maps to `./src/*`
- **Vite proxy**: `/api` and `/admin/api` proxy to `localhost:8080`

### Key Directories

```
src/                          # Frontend
├── components/               # React components (admin, causes, common, death, home, movie, search, show, etc.)
├── pages/                    # Page components
├── hooks/                    # Custom hooks
├── contexts/                 # React contexts
├── services/                 # API service layer
├── types/                    # TypeScript types
└── utils/                    # Utilities

server/src/                   # Backend
├── routes/                   # Express routes (public + admin/)
├── lib/                      # Core library modules
│   ├── death-sources/        # Death enrichment system (orchestrator, sources, AI providers)
│   ├── biography-sources/    # Biography enrichment system (orchestrator, sources, Claude synthesis)
│   │   └── surprise-discovery/  # Post-enrichment discovery agent (autocomplete, scoring, verification)
│   ├── shared/               # Shared utilities (concurrency, rate limiting, DDG search, sanitization)
│   ├── biography/            # Biography utilities (golden test cases, Wikipedia fetcher)
│   ├── jobs/                 # BullMQ queue manager, workers, handlers
│   ├── db/                   # Database query modules
│   ├── claude-batch/         # Claude Batch API integration
│   ├── entity-linker/        # Auto-link actor names in text
│   ├── og-image/             # Dynamic Open Graph image generation
│   └── prerender/            # Page prerendering for SEO/performance
├── middleware/               # Express middleware
└── test/                     # Test utilities

server/scripts/               # CLI scripts (seeding, backfilling, enrichment)
server/migrations/            # Database migrations (.cjs, .js)
e2e/                          # Playwright tests and screenshots
```

### Key API Routes
- `/api/movie/:id` - Movie details with deceased cast
- `/api/actor/:slug` - Actor profile with filmography
- `/api/show/:id` - TV show details
- `/api/search`, `/api/search/tv` - Search
- `/api/deaths/*` - Death discovery pages (by cause, decade, notable, unnatural)
- `/api/stats/*` - Recent deaths, COVID deaths, featured movie, trivia
- `/admin/api/*` - Admin dashboard (auth required)
- `/admin/api/biography-enrichment/*` - Biography enrichment management

### Key Dependencies

**Backend**: express, pg, ioredis, bullmq, @anthropic-ai/sdk, @debriefer/core + @debriefer/sources + @debriefer/browser + @debriefer/ai (research orchestration), commander, dotenv, pino, zod, node-pg-migrate, playwright-core (web scraping), newrelic

**Frontend**: react 18, react-router-dom 6, @tanstack/react-query, react-helmet-async, recharts, react-datepicker, slugify

**Build/Test**: vite, typescript, vitest, @playwright/test, @testing-library/react, eslint, prettier, tailwindcss, husky, lint-staged

## Environment Variables

**Required**:
- `TMDB_API_TOKEN` - TMDB API access

**Strongly recommended** (required for AI enrichment / highest quality results):
- `ANTHROPIC_API_KEY` - Claude API for death enrichment and biography enrichment synthesis

**Infrastructure**:
- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_URL` - Redis cache connection (optional in dev; caching is skipped if unavailable)
- `REDIS_JOBS_URL` - Redis for BullMQ jobs (optional in dev; job queue disabled if unavailable)
- `PORT` - Server port (default: 8080)

**Optional** (see `server/.env.example` for full list):
- `OMDB_API_KEY`, `TRAKT_API_KEY` - Ratings data
- `GOOGLE_SEARCH_API_KEY` + `GOOGLE_SEARCH_CX`, `BING_SEARCH_API_KEY`, `BRAVE_SEARCH_API_KEY` - Web search for enrichment
- `GOOGLE_BOOKS_API_KEY` - Google Books API for book-based enrichment (1,000 req/day free)
- `OPENAI_API_KEY`, `GOOGLE_AI_API_KEY`, `GROQ_API_KEY` - Additional AI providers
- `NEW_RELIC_LICENSE_KEY` - APM monitoring
- `GSC_SERVICE_ACCOUNT_EMAIL`, `GSC_PRIVATE_KEY` - Google Search Console

## Code Quality: Naming and Documentation

When renaming functions, changing APIs, or refactoring modules, **always update all references**:
- **Variable names**: If a function is renamed (e.g., `searchDuckDuckGo` → `webSearch`), rename all variables that referenced the old name (e.g., `ddgResult` → `searchResult`)
- **Code comments**: Update inline comments that reference old names or old behavior
- **Doc comments**: Update JSDoc/TSDoc `@param`, `@returns`, and description text
- **Error messages**: Update user-facing or log error strings (e.g., "No results found via DuckDuckGo" → "No results found via web search")
- **File-level doc blocks**: Update the module description at the top of each file
- **Prop names**: If behavior changes (e.g., prop now hides a section, not just a heading), rename the prop to match

## Code Quality: Defensive Coding

- **Null safety**: Always guard `rows[0]` with optional chaining and fallback (`rows[0]?.cnt ?? 0`). Guard config spreads (`...(config?.field ?? {})`)
- **DRY**: Extract helpers before duplicating logic across views (e.g., desktop table + mobile cards). Extract shared test mocks across files
- **Accessibility**: All text must meet WCAG AA contrast ratios (4.5:1 normal, 3:1 large). Icon-only links/buttons need `aria-label`. Touch targets minimum 44x44px. Don't use `aria-hidden` as the only content in a cell
- **External links**: All links to external domains must use `target="_blank" rel="nofollow noopener noreferrer"`. Exception: editorially verified source links (`sourceReliable: true`) may drop `nofollow` for E-E-A-T signaling
- **Source attribution must be provable**: Every fact attributed to a source must be traceable to that specific, verified source. Source attribution is captured at extraction time, not inferred after the fact. If provenance is unknown, the fact has no source link.
- **Type safety**: `pg` auto-parses JSON columns — type as parsed type (`MyType[]`), not `string`. Use `unknown` over `any`
- **AbortSignal**: Combine caller signals with timeouts using ternary + `AbortSignal.any()` — never `??` which defeats the timeout
- **Testing**: Ship tests with new code in the same commit. Assert payload contents, not just that functions were called. Mock data types must match real SQL output types

## GitHub Copilot Review Awareness

Every PR is auto-reviewed by GitHub Copilot. Write code that preemptively addresses
common Copilot findings:

- Guard ALL `rows[0]` access with optional chaining and fallback/early-return
- Add explicit return types on all exported functions
- Keep route handlers under 60 lines — extract queries to `server/src/lib/db/`, transforms to helpers
- Add JSDoc on exported route handlers describing request params and response shape
- Never leave `catch` blocks that swallow errors silently — always log with pino
- Prefer early returns over deep nesting (guard clauses at top of function)
- All new or modified routes MUST have a corresponding `.test.ts` file
- When modifying an untested file, create a test file with at least happy-path and error tests

### Test Coverage Enforcement

When modifying any file in `server/src/routes/` or `server/src/lib/`, check if a
corresponding `.test.ts` file exists. If not, create one with at least:
- Happy-path test (valid input → expected output)
- Error-handling test (database error → 500 response)
- Edge case test (empty results, missing optional params)

To find route files without a same-name adjacent `.test.ts` (note: this may flag files covered indirectly via barrel re-exports or consolidated tests): `find server/src/routes -name '*.ts' ! -name '*.test.ts' ! -name '*.d.ts' | while read f; do [ ! -f "${f%.ts}.test.ts" ] && echo "$f"; done`

## CI Workflow (`ci.yml`)

The CI workflow splits build from tests to minimize E2E critical path:

| Job | Blocks E2E? | Notes |
|-----|-------------|-------|
| `frontend-build` | Yes | Quality checks + Vite build + artifact |
| `backend-build` | Yes | Quality checks + tsc build + artifact |
| `frontend-test` | No | Unit tests (+ coverage on push) |
| `backend-test` | No | Containers + migrations + unit tests |
| `security-audit` | No | `continue-on-error: true` at job level |
| `e2e` | — | Downloads build artifacts, sharded 3-way |

### `continue-on-error` in GitHub Actions

**Job-level `continue-on-error: true`** allows the workflow to continue and ultimately succeed even if that job fails (whether from a single step or multiple steps). Individual steps can still fail and stop any *later* steps in the same job from running. If you need all steps in a multi-step job to run regardless of earlier failures, add `continue-on-error: true` at the step level for those steps.

## Development Notes

- `npm run dev` starts Docker Compose (`docker-compose.dev.yml`) for PostgreSQL on port 5437 and Redis on port 6379, then runs Vite (frontend HMR on :5173) and tsx watch (backend auto-restart on :8080) concurrently
- Vite proxies `/api` and `/admin/api` requests to the backend
- Pre-commit hooks run ESLint and Prettier via husky + lint-staged
- Production runs in Docker containers: app, worker, nginx, cron, PostgreSQL, two Redis instances (cache + jobs)
- Cron jobs: TMDB sync (every 2h), sitemap generation (daily 6 AM PT), GSC snapshot (daily 7 AM PT), movie seeding (weekly Sun 4 AM PT), find uncertain deaths (weekly Sun 5 AM PT)

### Cache Invalidation

**When modifying actor data directly** (via SQL, scripts, or one-off operations), always invalidate the Redis cache so the frontend reflects the change. The API caches actor responses in Redis — without invalidation, stale data will be served.

**ALWAYS use the `invalidateActorCache` function** — never manually `redis-cli DEL` individual keys. The function handles all cache key types (profile, death, related actors, prerender, SSR) plus pattern-based cleanup. Manual DEL misses keys and causes stale data.

```bash
# Find cache keys for an actor (dev only — use SCAN in production)
redis-cli -h localhost -p 6379 --scan --pattern "*{ACTOR_ID}*"
```

The `invalidateActorCache(actorId)` function in `server/src/lib/cache.ts` handles this programmatically — use it in scripts. The bio enrichment DB writer (`writeBiographyToProduction`) already calls it after writes. One-off SQL changes bypass this, so manual invalidation is required.

**Do not** use `curl` to verify data after cache invalidation — that re-populates the cache. Instead use `redis-cli GET` to inspect the cache or query the database directly.

**When a migration changes the shape of a cached column** (e.g., `text[]` → JSONB objects), the Redis cache still serves the old format until TTL expires. This causes frontend bugs when code expects the new shape. **Always** make the frontend resilient to both old and new formats with a normalizer function, and flush affected cache keys in the migration or a post-migration script.

### Data Source Hierarchy

Actor data comes from multiple sources. When modifying actor data, understand which source takes priority:
- **`actors` table** — canonical source for name, birthday, deathday, profile_path, known_for_department. Synced periodically from TMDB but can be manually overridden.
- **TMDB API** — still called on cache miss for `place_of_birth` (to be removed after backfill). Never use TMDB data to override manually corrected DB fields.
- **`actor_biography_details` table** — enriched biography fields (narrative, facts, SEO fields). Written by enrichment pipeline.
- **`actor_death_circumstances` table** — death narrative, circumstances. Written by enrichment pipeline.
- **Redis cache** — caches the full API response. TTL-based expiry. Must be invalidated after any DB change.

## JavaScript/CommonJS Files

These must remain JS/CJS for tooling compatibility: `eslint.config.js`, `postcss.config.js`, `tailwind.config.js`, `server/migrations/*.cjs`, `server/newrelic.cjs`
