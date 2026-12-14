# Dead on Film — Application and Project Overview

_Inventory reviewed 2026-11-07._

## Identity and lineage

- Repository: [`chenders/deadonfilm`](https://github.com/chenders/deadonfilm)
- Local root: `/Users/chris/Source/deadonfilm`
- Current checkout: `fix/retired-claude-model-ids`, ahead of `main` with the current New Relic and model-compatibility fixes.
- GitHub metadata: public TypeScript repository, MIT license, and `fork: false`.
- The project history in `README.md` says it began on 2015-03-02 as a Flask/IMDbPY/PostgreSQL question—“which actors in this movie are dead?”—and evolved through movies, TV, mortality statistics, a Node backend, React frontend, and AI enrichment.
- No parent repository or fork relationship is recorded. The project is independent of the AnxietyWatch family, Universal Truth Testing, GTV BLE Remote, and AirMedSim.

## What the application is

Dead on Film is a public web application for biographies, death records, and mortality analysis across film and television. Its data model covers over half a million people and well over a hundred thousand movies/TV shows, including tens of thousands of known deceased people. It treats cast members as people rather than only performers, then connects personal biography, death circumstances, sources, and actuarial comparison.

The public product has two complementary experiences:

- editorial/discovery pages for actor lives, death circumstances, causes, decades, notable and unusual deaths; and
- a data-backed mortality layer that compares observed deaths with expected mortality from SSA life tables and provides production-level statistics.

The application is self-hosted in production: React/Vite frontend, Express/TypeScript backend, PostgreSQL 16, Redis 7, BullMQ workers, Docker Compose, Cloudflare Tunnel, and New Relic APM.

## What is implemented or materially present

### Public product

- Actor profiles with personal narratives, filmography, death data, and source links.
- Movie, TV show, season, and episode pages with deceased-cast and mortality context.
- Search, cause-of-death taxonomy, deaths by decade, COVID deaths, unnatural deaths, notable deaths, and discovery pages.
- SEO-oriented routes, dynamic sitemaps, Open Graph rendering, and prerendering.

### Biography and death research

- A concise biography generator using TMDB/Wikipedia material and Claude with editorial gates against unsupported superlatives and hagiography.
- A deeper multi-source biography-enrichment pipeline that researches sources such as Wikipedia, Britannica, TCM, AllMusic, news archives, books, and obituary/historical sites, then synthesizes narrative, lesser-known facts, and life-circumstance tags.
- A surprise-discovery agent that uses autocomplete associations, incongruity scoring, Reddit research, and reliable-journalistic verification before integrating a fact.
- A death-research pipeline that starts with structured sources, expands through search/news/archive sources, consults multiple AI providers, and consolidates results into confidence-scored, source-attributed records.
- The README reports approximately 42% cause-of-death coverage across the deceased-actor population; source coverage is not the same as universal truth, so attribution and confidence remain central.

### Mortality analysis

- SSA period life-table data and actuarial utilities.
- Expected-deaths and mortality-surprise calculations based on actor age and release year.
- Cached movie metadata and actor-appearance relationships for cross-production analysis.
- Labels such as unusually high, higher than expected, as expected, and lower than expected.

### Operations and administration

- PostgreSQL raw-SQL access rather than an ORM, Redis caching, BullMQ background jobs, and admin routes/pages for enrichment, review, queues, jobs, cause mappings, actor editing, and system operations.
- New Relic instrumentation, scheduled TMDB synchronization, sitemap/GSC snapshots, movie seeding, and uncertain-death review workflows.
- Source-attribution and cache-invalidation rules are treated as correctness constraints: facts must be traceable to the source that supplied them, and direct data writes must invalidate the complete actor cache family.

## What it will do next

The documented forward work includes:

- an interactive timeline showing when cast members died after a production;
- actor-connection network graphs through shared movies;
- mortality analysis by genre and director;
- continued expansion and verification of biography/death enrichment, discovery pages, SEO, and data freshness;
- further observability and performance work around PostgreSQL, Redis, background jobs, and external-provider reliability.

The application’s longer-term direction is not simply “more AI.” It is a provenance-backed editorial database: richer human narratives, more complete death records, and more useful comparisons while retaining the ability to explain where a claim came from.

## Problems encountered and the design responses

### Database and query cost grew with the catalog

The project addressed expensive recent-deaths/all-deaths queries by removing an unnecessary CTE and reducing PostgreSQL polling overhead. Redis caching and explicit cache invalidation are now part of the operational contract, because stale actor responses otherwise survive direct database edits.

### Enrichment results could be stale, empty, or weakly attributed

The enrichment system gained source-reliable flags, shared reliable-domain definitions, stale-cache fixes for lesser-known facts, structured source-attribution, and an enrichment/review dashboard. The rule is that a source link is captured at extraction time; it is not inferred after synthesis.

### AI providers and model identifiers changed under the application

The current branch fixes retired Claude model IDs and current-generation API incompatibilities. The system supports multiple providers and orders expensive or high-quality steps after cheaper structured sources, so a single provider failure does not erase the entire pipeline.[^dof-provider-correction]

### Production monitoring was misleading

Recent changes corrected New Relic performance/error-rate behavior, aligned the APM hostname with the infrastructure agent so the database was instrumented, fixed environment loading and configuration crashes, and removed dead instrumentation. These fixes address observability of the system rather than editorial content itself.

### SEO output could be technically valid but still poor

The project removed duplicate meta descriptions that caused generic search snippets, added structured data and source-attributed facts, and maintains sitemap/GSC snapshot jobs. The result is an application that treats search discovery as part of the product, not an afterthought.

### Scale created a reliability gap between code and background work

BullMQ queues, separate workers, migration discipline, job-run/dead-letter pages, and administrative review surfaces make long enrichment jobs inspectable. The remaining challenge is keeping those controls aligned with provider rate limits, stale caches, partial results, and the cost of re-running research.

## Current limits and open risks

- AI-enriched biography and cause-of-death records can still be incomplete or wrong; source attribution and confidence do not make an inference a fact.
- Cause-of-death coverage is partial, and the most interesting records are often the hardest to verify.
- External APIs, search engines, books, archives, and model providers can change, rate-limit, disappear, or disagree.
- The repository is a production web application, but the current checkout is a fix branch rather than a clean `main` snapshot.
- README instructions contain some historical/operational assumptions; verify deployment configuration and data freshness before treating prose metrics as live measurements.

## High-signal files

## Footnotes on correction history

[^dof-provider-correction]: The current branch and commit history explicitly record retired Claude model IDs and current-generation API incompatibility fixes. That is a documented correction to AI-provider integration drift; it should not be read as evidence that the generated biographies themselves are automatically trustworthy.

- [`README.md`](README.md) — product history, features, architecture, and public positioning.
- [`CLAUDE.md`](CLAUDE.md) — architecture, operations, source hierarchy, caching, testing, and review rules.
- [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md) — completed mortality-analysis phases and planned visualizations.
- [`src/services/api.ts`](src/services/api.ts) and [`server/src/`](server/src) — public/admin service boundaries.
- [`server/src/lib/death-sources/`](server/src/lib/death-sources) and [`server/src/lib/biography-sources/`](server/src/lib/biography-sources) — enrichment architecture.

