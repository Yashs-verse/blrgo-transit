<!-- GSD:project-start source:PROJECT.md -->

## Project

**Local Public Transportation Information & Route Assistance System (1BCP308)**

A commuter-first public transit web application helping commuters—especially newcomers unfamiliar with Bengaluru—navigate the North-to-Central Bengaluru corridor easily, affordably, and stress-free without confusion over BMTC bus numbers, transfer points, or fair local fares. Built with Next.js (App Router), React, TypeScript, Tailwind CSS, OpenStreetMap + Leaflet, and Supabase (PostgreSQL), it guides users through a 5-step journey flow from stop discovery to an interactive turn-by-turn Co-Pilot guide.

**Core Value:** Public transport (BMTC Bus & Namma Metro) is always the hero: every journey prioritizes affordable, understandable bus and metro routes with plain-English landmarks, restricting bike-taxis, autos, and cabs strictly to first/last-mile connectors or transparent fair-fare fallbacks.

### Constraints

- **Tech Stack**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons; Mapping via OpenStreetMap + Leaflet (`leaflet`, `react-leaflet`) MUST load via `next/dynamic` with `{ ssr: false }`.
- **Database Architecture**: Relational tables (`stops`, `routes`, `route_stops`) modeled identically in TypeScript (`src/data/transitData.ts`) in Phase 1 and PostgreSQL/Supabase in Phase 2.
- **Strict Scope Guardrails**: Public Transport First (BMTC Bus & Namma Metro always primary); Rapido, Namma Yatri/Meter Auto, and Uber strictly restricted to First/Last-Mile Connectors (>1 km or avoiding 2+ messy transfers) or Secondary Fair-Fare Fallbacks.
- **UI/Design**: Clean minimalist light theme with subtle glassmorphism; mobile-first responsive with desktop split-screen.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended | Confidence |
|------------|---------|---------|-----------------|------------|
| **Next.js (App Router)** | `16.5.0` *(installed)* | Full-stack React framework, routing, Turbopack bundling, Vercel deployment | Already scaffolded in `package.json` with `src/` layout, `cacheComponents: true`, and `partialPrefetching: true`. Provides native `optimizePackageImports` for `lucide-react` and clean Phase 1 static-data → Phase 2 Supabase Server Component evolution. | **HIGH** |
| **React & React DOM** | `19.3.1` *(installed)* | UI rendering & Concurrent/Activity primitives | Installed in workspace. Supports React 19 native hooks (`useTransition`, `useActionState`), `<Activity>` state preservation under Next.js 16 `cacheComponents`, and `react-leaflet` v5's React 19 peer contract. | **HIGH** |
| **TypeScript** | `^5` *(installed)* | End-to-end type safety across transit data, routing engine, and Supabase rows | Configured with `strict: true` and `@/*` path alias in `tsconfig.json`. Ensures 1:1 schema parity between Phase 1 `src/data/transitData.ts` (`stops`, `routes`, `route_stops`) and Phase 2 PostgreSQL tables. | **HIGH** |
| **Tailwind CSS v4 + `@tailwindcss/turbopack`** | `4.3.3` *(installed)* | Utility-first styling and light glassmorphism design system | Configured directly in `next.config.ts` via `turbopack.rules["*.css"]`. Native CSS-first `@theme inline` tokens and backdrop-blur utilities (`bg-white/75 backdrop-blur-md border-slate-200/80 shadow-sm`) deliver crisp minimalist light glassmorphism with zero extra UI framework overhead. | **HIGH** |
| **Leaflet** | `^1.9.4` *(latest stable)* | Core interactive OpenStreetMap tile, polyline, and marker engine | Zero API key cost, open-source OSM tiles, lightweight (~42 KB gzipped), and works smoothly on mid-range mobile devices in Bengaluru. Must stay on `1.9.4` (NOT `2.0.0-beta.6`) to match `react-leaflet@5.0.0`. | **HIGH** |
| **React-Leaflet** | `^5.0.0` *(latest stable)* | Declarative React 19 bindings for Leaflet (`MapContainer`, `TileLayer`, `Polyline`, `CircleMarker`, `Popup`) | `react-leaflet@5.0.0` explicitly declares `peerDependencies: { react: '^19.0.0', leaflet: '^1.9.0', 'react-dom': '^19.0.0' }` — installs cleanly alongside React `19.3.1` with zero `--legacy-peer-deps` hacks. Declarative JSX syncs selected route legs, stop pins, and Co-Pilot active step highlights directly from React state. | **HIGH** |
| **Lucide React** | `^1.88.0` | Crisp line icons for Bus, Train/Metro, Footprints, Bike/Auto connectors, Stop facilities, and GPS | Explicitly supports `react: ^19.0.0`. Included in Next.js 16's default `optimizePackageImports` list (automatically rewrites barrel imports into direct icon imports), and works in both Server and Client Components. | **HIGH** |
| **Supabase JS Client (`@supabase/supabase-js`)** | `^2.120.0` | Phase 2 PostgreSQL client for querying `stops`, `routes`, and `route_stops` | Official TypeScript client matching Phase 2 relational schema. Supports stateless `anon` reads that can be safely wrapped in Next.js 16 `'use cache'` functions without touching `cookies()`. | **HIGH** |
| **Supabase SSR (`@supabase/ssr`)** | `^0.12.7` | Cookie-aware Next.js Server Component / Route Handler Supabase helper (Phase 2+) | Compatible with `@supabase/supabase-js@^2.114.0` and Next.js 16 async `cookies()`. Use only for uncached dynamic/per-user endpoints (e.g., if feedback/saved trips are added later), not inside `'use cache'` blocks. | **MEDIUM** |

### Supporting Libraries

| Library | Version | Purpose | When to Use | Confidence |
|---------|---------|---------|-------------|------------|
| **`@types/leaflet`** | `^1.9.23` *(dev)* | TypeScript definitions for Leaflet `L.LatLngBoundsExpression`, `L.DivIcon`, `L.Map` | Always — required in `devDependencies` for strict TypeScript checking in map components and `useMap()` hooks. | **HIGH** |
| **`clsx`** | `^2.1.1` | Conditional CSS class composition | Use in a tiny `src/lib/cn.ts` helper for dynamic glass card states, route mode badges (BMTC vs Metro vs Connector), and active Co-Pilot steps. | **HIGH** |
| **`tailwind-merge`** | `^3.7.3` | Conflict-free Tailwind v4 utility class merging | Pair with `clsx` in `cn()` when reusable glass UI primitives accept `className` overrides. | **HIGH** |
| **`zod`** | `^4.6.7` | Runtime validation for environment variables, URL search params, and Supabase query responses | Recommended for Phase 2 (validating `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` and DB rows) and optional Phase 1 route-query URL parsing. | **MEDIUM** |
| **`vitest`** | `^5.1.2` *(dev)* | Fast TypeScript unit test runner | Strongly recommended for verifying deterministic Phase 1 routing logic: Haversine distance, walking-time calculation, Direct / 1-Transfer / Smart Hybrid / Fair-Fare Fallback classification, and "Missed Bus / Stuck?" rerouting. | **HIGH** |
| **`@playwright/test`** | `^1.65.2` *(dev)* | End-to-end browser testing (mobile viewport + desktop split-screen) | Recommended for Phase 3 QA: verifying Leaflet map hydration (`ssr: false`), OSM tile container sizing, 5-step commuter flow on mobile (375px) & desktop (1280px), and deep links. | **MEDIUM** |
| **`supabase` (CLI)** | `^3.5.0` *(npx / dev)* | Local schema migrations, SQL seeding, and `supabase gen types typescript` | Use in Phase 2 (`npx supabase gen types typescript`) to generate strongly typed DB definitions matching `src/data/transitData.ts`. | **MEDIUM** |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **Turbopack** (`next dev` / `next build`) | Default Rust bundler in Next.js 16.5.0 | Already active. Note `next.config.ts` binds `"*.css"` to `@tailwindcss/turbopack` — verify `leaflet/dist/leaflet.css` imports cleanly in `globals.css` during Phase 1 setup. |
| **ESLint 10 + `eslint-config-next` (`16.5.0`)** | Linting for Core Web Vitals, React hooks, and TypeScript | Already configured in `eslint.config.mjs`. Enforces Next.js App Router & Server/Client boundary rules. |
| **`next/font/google`** | Self-hosted Google Fonts (`Geist` & `Geist_Mono` configured in `src/app/layout.tsx`) | Already wired in `layout.tsx`. Keep `Geist` for crisp transit timetable numbers, ₹ fares, and plain-English landmarks. |

## Installation

# Phase 1 — Mapping, Icons & Styling Utilities

# Phase 2 — Supabase PostgreSQL Integration & Validation

# Phase 3 — E2E Mobile & Split-Screen QA (optional dev)

## Critical Next.js 16.5.0 + React 19.3.1 + Tailwind v4 Configuration Rules

## Alternatives Considered

| Category | Recommended | Alternative | When to Use Alternative |
|----------|-------------|-------------|-------------------------|
| **Leaflet Integration** | **`react-leaflet@5.0.0`** | **Raw `leaflet@1.9.4` imperative wrapper (`useRef` + `useEffect`)** | Choose raw `leaflet` **only** if you need heavy third-party Leaflet plugins (`leaflet.markercluster`, `leaflet-routing-machine`, custom Canvas renderers) that have no v5 React wrapper, or if you hit an edge-case `<Activity>` double-init bug. For our 20–25 stops and 10–12 routes (`Polyline`, `CircleMarker`, `Popup`, `useMap`), `react-leaflet@5.0.0` is cleaner, natively supports React 19, and avoids hundreds of lines of imperative layer-diffing boilerplate. |
| **Map Provider** | **Leaflet + OpenStreetMap** | **MapLibre GL JS / Google Maps JS API** | Use MapLibre GL JS for 3D vector tiles at city-wide scale (10,000+ live buses), or Google Maps if real-time proprietary traffic/fare APIs are budgeted. For this curated 25-stop corridor, Leaflet + OSM is explicitly mandated, zero-cost, and zero-API-key. |
| **UI Components** | **Tailwind v4 utilities + `clsx` / `tailwind-merge`** | **shadcn/ui or MUI / Chakra** | Use shadcn/ui only if the app expands to complex multi-field forms, data tables, and date pickers. Here, light glassmorphism cards, pill filters, and a Co-Pilot checklist are faster and lighter with pure Tailwind v4 + `lucide-react`. |
| **Database Access (Phase 2)** | **`@supabase/supabase-js` (+ `@supabase/ssr`)** | **Prisma or Drizzle ORM** | Use Drizzle/Prisma if the backend grows to complex multi-table transactions, background workers, or non-Supabase Postgres portability. With only 3 read-heavy relational tables (`stops`, `routes`, `route_stops`), direct Supabase client + SQL schema + RLS is zero-boilerplate and matches `BRIEF.md`. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **`leaflet@2.0.0-alpha.1` / `2.0.0-beta.6`** | Removes the global `L` factory API and switches to ES6 class constructors; **breaks `react-leaflet@5.0.0`** at runtime. | `leaflet@^1.9.4` |
| **`react-leaflet@4.x` or `6.0.0-beta.1`** | `v4` targets React 18 (peer conflict with React `19.3.1`); `v6` is an unstable beta targeting Leaflet 2.0. | `react-leaflet@^5.0.0` |
| **`leaflet-defaulticon-compatibility@0.1.2`** | Unmaintained since July 2023 and unnecessary when rendering crisp custom transit `<CircleMarker>` / `L.divIcon` pins. | Custom `<CircleMarker>` / `L.divIcon` (or `public/leaflet/` PNGs) |
| **`dynamic(..., { ssr: false })` in a Server Component** | Explicitly unsupported in Next.js 16 App Router; causes compile errors. | Put `dynamic(..., { ssr: false })` inside a `'use client'` wrapper component |
| **`@supabase/auth-helpers-nextjs`** | Deprecated by Supabase in favor of `@supabase/ssr`. | `@supabase/supabase-js@^2.120.0` + `@supabase/ssr@^0.12.7` |
| **`cookies()` inside `'use cache'` functions** | Next.js 16 `cacheComponents` forbids request-time APIs inside `'use cache'` scopes. | Stateless `createClient` from `@supabase/supabase-js` for public transit reads |
| **Dark theme `@media (prefers-color-scheme: dark)` in `globals.css`** | Violates strict light glassmorphism UI guardrail (`BRIEF.md`). | Light-only CSS custom properties in `:root` |
| **Google Maps / Mapbox / Ride-hail SDKs** | Introduces paid API keys and violates the zero-key OSM + Public-Transport-First guardrails. | OpenStreetMap tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`) + simple URL deep links (`https://www.google.com/maps/dir/...`, `https://m.uber.com/ul/...`) in Phase 3 |

## Stack Patterns by Variant

- Import typed `stops`, `routes`, and `routeStops` from `src/data/transitData.ts` (mirroring the exact Phase 2 PostgreSQL column names in `snake_case` or mapped DTOs).
- Keep the routing engine (`src/lib/routing/`) pure TypeScript with zero browser/DOM/Supabase imports so it runs identically in Vitest unit tests, Server Components, and Client Components.
- Keep `src/lib/transitRepository.ts` behind an async data-fetching boundary so switching from `src/data/transitData.ts` to `@supabase/supabase-js` requires changing only the repository implementation (with `transitData.ts` retained as fallback/seed source).
- Enable Row Level Security (RLS) on `stops`, `routes`, and `route_stops` with public `SELECT` policies (`anon` read-only) so client or cached server reads require no service-role secret.
- Render a single `<TransitMapLoader />` instance on the page and use responsive Tailwind layout (`hidden lg:block` or toggleable mobile sheet/tab) plus `map.invalidateSize()` on visibility change so Leaflet never double-mounts or loses pan/zoom state when switching between Route List and Map view.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `next@16.5.0` | `react@19.3.1`, `react-dom@19.3.1` | Installed & verified in `package.json`; Turbopack is the default bundler. |
| `react-leaflet@5.0.0` | `react@^19.0.0`, `react-dom@^19.0.0`, `leaflet@^1.9.0` | Verified via `npm view react-leaflet peerDependencies`. Pair with `leaflet@^1.9.4` and `@types/leaflet@^1.9.23`. |
| `lucide-react@1.88.0` | `react@^19.0.0` | Verified via `npm view lucide-react peerDependencies`. Auto-optimized by Next.js 16 `optimizePackageImports`. |
| `@tailwindcss/turbopack@4.3.3` | `tailwindcss@4.3.3`, `next@16.5.0` | Installed & wired in `next.config.ts`. Requires `.leaflet-container img { max-width: none !important; }` to counter Tailwind v4 Preflight. |
| `@supabase/ssr@0.12.7` | `@supabase/supabase-js@^2.114.0` | Verified via `npm view @supabase/ssr peerDependencies`; compatible with `@supabase/supabase-js@2.120.0`. |

## Sources

- **Local Workspace & Next.js 16.5.0 Bundled Docs (HIGH confidence):**
- **Live npm Registry Metadata (HIGH confidence):**
- **Cross-Checked Web Sources (MEDIUM confidence):**

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
