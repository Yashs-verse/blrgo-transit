# Stack Research

**Domain:** Local Public Transportation Information & Route Assistance Web App (North-to-Central Bengaluru Transit Corridor)
**Researched:** 2026-12-06
**Overall Confidence:** HIGH (package versions and peer dependencies verified directly against the workspace scaffold and npm registry; Next.js 16.5.0 + `@tailwindcss/turbopack` 4.3.3 behaviors verified in local `node_modules/next/dist/docs/`)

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

---

## Installation

```bash
# Phase 1 — Mapping, Icons & Styling Utilities
npm install leaflet@^1.9.4 react-leaflet@^5.0.0 lucide-react@^1.88.0 clsx@^2.1.1 tailwind-merge@^3.7.3
npm install -D @types/leaflet@^1.9.23 vitest@^5.1.2

# Phase 2 — Supabase PostgreSQL Integration & Validation
npm install @supabase/supabase-js@^2.120.0 @supabase/ssr@^0.12.7 zod@^4.6.7

# Phase 3 — E2E Mobile & Split-Screen QA (optional dev)
npm install -D @playwright/test@^1.65.2
```

---

## Critical Next.js 16.5.0 + React 19.3.1 + Tailwind v4 Configuration Rules

1. **Client-Only Boundary for Leaflet (`next/dynamic` with `{ ssr: false }`)** *(Verified in `node_modules/next/dist/docs/app/guides/lazy-loading.md`)*
   - In Next.js 16 App Router, `ssr: false` **cannot** be called inside a Server Component (`app/page.tsx`). Attempting to do so throws a build error.
   - **Required Pattern:** Create a Client Component shell (e.g., `src/components/map/TransitMapLoader.tsx` marked `'use client'`) that imports the map component via `dynamic(() => import('./TransitMap'), { ssr: false, loading: () => <MapSkeleton /> })`. `TransitMap.tsx` itself is also `'use client'` and imports `react-leaflet` + `leaflet`.

2. **React 19 Strict Mode & Next.js 16 `cacheComponents` (`<Activity>`) Map Lifecycle** *(Verified in `cacheComponents.md` + web search)*
   - Next.js 16 App Router runs React Strict Mode (`true` by default) in dev, AND `cacheComponents: true` uses React `<Activity mode="hidden">` during route transitions (cleaning up effects without unmounting DOM nodes).
   - `react-leaflet@5.0.0` initializes `<MapContainer>` cleanly across React 19 Strict Mode mount/unmount cycles.
   - **Must-have safeguard:** Add a small child controller inside `<MapContainer>` using `useMap()` that calls `map.invalidateSize()` (inside a `ResizeObserver` or layout-state `useEffect`) and `map.fitBounds(...)` when routes change. This prevents Leaflet's "gray/half-rendered tiles" bug when toggling between mobile list/map views, resizing desktop split-screen panes, or resuming from `<Activity mode="hidden">`.
   - Never conditionally re-create the `<MapContainer>` wrapper on every filter click; pass reactive props (`stops`, `activeRoute`, `activeStepIndex`) to child layers (`<Polyline>`, `<CircleMarker>`, `<Marker>`) inside a persistent `<MapContainer>`.

3. **Tailwind CSS v4 Preflight vs. Leaflet Tiles & Mandatory Light Theme** *(Verified in `src/app/globals.css` + Tailwind v4 cross-check)*
   - Tailwind v4 injects `img { max-width: 100%; height: auto; }`, which distorts/breaks Leaflet map tiles unless overridden. Add the following to `src/app/globals.css` **after** `@import "tailwindcss";` and `@import "leaflet/dist/leaflet.css";`:
     ```css
     .leaflet-container img,
     .leaflet-tile {
       max-width: none !important;
     }
     ```
   - **Remove Dark Mode Override in `src/app/globals.css`:** The scaffolded `globals.css` currently includes `@media (prefers-color-scheme: dark) { :root { --background: #0a0a0a; ... } }`. Project guardrails (`BRIEF.md`) forbid a dark theme or heavy gradients — remove that media query and lock `:root` to the minimalist light palette (`#f8fafc` / `#ffffff`).
   - **Turbopack CSS Import Check:** Because `next.config.ts` sets `turbopack.rules["*.css"]` to `@tailwindcss/turbopack`, import `leaflet/dist/leaflet.css` in `src/app/globals.css` (or `TransitMap.tsx`) and verify `npm run build` early in Phase 1; if `@tailwindcss/turbopack` rejects any relative image `url(...)` inside `leaflet.css`, serve `leaflet.css` or scope the rule cleanly (using `L.divIcon` / `CircleMarker` avoids Leaflet's default CSS image URLs anyway).

4. **Custom Transit Markers Instead of Default Leaflet PNGs**
   - Modern bundlers (including Turbopack) break Leaflet's default `marker-icon.png` relative path resolution.
   - **Prescriptive choice:** Render transit stops, Metro stations, and user GPS location using `react-leaflet`'s `<CircleMarker>` and custom HTML/SVG `L.divIcon` (paired with Tailwind classes / Lucide-style inline SVGs) rather than installing `leaflet-defaulticon-compatibility@0.1.2` (unmaintained since July 2023). If a standard pin PNG is ever needed, copy Leaflet's 3 PNGs into `public/leaflet/` and call `L.Icon.Default.mergeOptions(...)` once on the client.

5. **Phase 2 Supabase + Next.js 16 `cacheComponents: true` Rule** *(Verified in `cacheComponents.md` + search)*
   - Public transit corridor reads (`stops`, `routes`, `route_stops`) are shared, read-mostly catalog data. When caching them in Server Components with `'use cache'` + `cacheLife(...)` + `cacheTag('transit-corridor')`, **use a stateless `createClient(url, anonKey)` from `@supabase/supabase-js`**, NOT `@supabase/ssr`'s cookie-reading client, because Next.js 16 forbids calling `cookies()` inside `'use cache'`.

---

## Alternatives Considered

| Category | Recommended | Alternative | When to Use Alternative |
|----------|-------------|-------------|-------------------------|
| **Leaflet Integration** | **`react-leaflet@5.0.0`** | **Raw `leaflet@1.9.4` imperative wrapper (`useRef` + `useEffect`)** | Choose raw `leaflet` **only** if you need heavy third-party Leaflet plugins (`leaflet.markercluster`, `leaflet-routing-machine`, custom Canvas renderers) that have no v5 React wrapper, or if you hit an edge-case `<Activity>` double-init bug. For our 20–25 stops and 10–12 routes (`Polyline`, `CircleMarker`, `Popup`, `useMap`), `react-leaflet@5.0.0` is cleaner, natively supports React 19, and avoids hundreds of lines of imperative layer-diffing boilerplate. |
| **Map Provider** | **Leaflet + OpenStreetMap** | **MapLibre GL JS / Google Maps JS API** | Use MapLibre GL JS for 3D vector tiles at city-wide scale (10,000+ live buses), or Google Maps if real-time proprietary traffic/fare APIs are budgeted. For this curated 25-stop corridor, Leaflet + OSM is explicitly mandated, zero-cost, and zero-API-key. |
| **UI Components** | **Tailwind v4 utilities + `clsx` / `tailwind-merge`** | **shadcn/ui or MUI / Chakra** | Use shadcn/ui only if the app expands to complex multi-field forms, data tables, and date pickers. Here, light glassmorphism cards, pill filters, and a Co-Pilot checklist are faster and lighter with pure Tailwind v4 + `lucide-react`. |
| **Database Access (Phase 2)** | **`@supabase/supabase-js` (+ `@supabase/ssr`)** | **Prisma or Drizzle ORM** | Use Drizzle/Prisma if the backend grows to complex multi-table transactions, background workers, or non-Supabase Postgres portability. With only 3 read-heavy relational tables (`stops`, `routes`, `route_stops`), direct Supabase client + SQL schema + RLS is zero-boilerplate and matches `BRIEF.md`. |

---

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

---

## Stack Patterns by Variant

**Phase 1 (Walking Prototype — Local Relational Data):**
- Import typed `stops`, `routes`, and `routeStops` from `src/data/transitData.ts` (mirroring the exact Phase 2 PostgreSQL column names in `snake_case` or mapped DTOs).
- Keep the routing engine (`src/lib/routing/`) pure TypeScript with zero browser/DOM/Supabase imports so it runs identically in Vitest unit tests, Server Components, and Client Components.

**Phase 2 (Supabase PostgreSQL Backend):**
- Keep `src/lib/transitRepository.ts` behind an async data-fetching boundary so switching from `src/data/transitData.ts` to `@supabase/supabase-js` requires changing only the repository implementation (with `transitData.ts` retained as fallback/seed source).
- Enable Row Level Security (RLS) on `stops`, `routes`, and `route_stops` with public `SELECT` policies (`anon` read-only) so client or cached server reads require no service-role secret.

**Desktop Split-Screen vs. Mobile View Toggle:**
- Render a single `<TransitMapLoader />` instance on the page and use responsive Tailwind layout (`hidden lg:block` or toggleable mobile sheet/tab) plus `map.invalidateSize()` on visibility change so Leaflet never double-mounts or loses pan/zoom state when switching between Route List and Map view.

---

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `next@16.5.0` | `react@19.3.1`, `react-dom@19.3.1` | Installed & verified in `package.json`; Turbopack is the default bundler. |
| `react-leaflet@5.0.0` | `react@^19.0.0`, `react-dom@^19.0.0`, `leaflet@^1.9.0` | Verified via `npm view react-leaflet peerDependencies`. Pair with `leaflet@^1.9.4` and `@types/leaflet@^1.9.23`. |
| `lucide-react@1.88.0` | `react@^19.0.0` | Verified via `npm view lucide-react peerDependencies`. Auto-optimized by Next.js 16 `optimizePackageImports`. |
| `@tailwindcss/turbopack@4.3.3` | `tailwindcss@4.3.3`, `next@16.5.0` | Installed & wired in `next.config.ts`. Requires `.leaflet-container img { max-width: none !important; }` to counter Tailwind v4 Preflight. |
| `@supabase/ssr@0.12.7` | `@supabase/supabase-js@^2.114.0` | Verified via `npm view @supabase/ssr peerDependencies`; compatible with `@supabase/supabase-js@2.120.0`. |

---

## Sources

- **Local Workspace & Next.js 16.5.0 Bundled Docs (HIGH confidence):**
  - `D:/Community_project/package.json`, `D:/Community_project/next.config.ts`, `D:/Community_project/src/app/globals.css`, `D:/Community_project/src/app/layout.tsx`, `D:/Community_project/tsconfig.json`, `D:/Community_project/eslint.config.mjs`
  - `D:/Community_project/node_modules/next/dist/docs/app/guides/lazy-loading.md` (`next/dynamic` `{ ssr: false }` Client Component boundary)
  - `D:/Community_project/node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` (`cacheComponents`, `'use cache'`, and `<Activity>` route state preservation)
  - `D:/Community_project/node_modules/next/dist/docs/app/api-reference/turbopack.md` and `D:/Community_project/node_modules/@tailwindcss/turbopack/README.md`
- **Live npm Registry Metadata (HIGH confidence):**
  - `npm view` checks for `react-leaflet@5.0.0`, `leaflet@1.9.4` (`2.0.0-beta.6` dist-tag), `@types/leaflet@1.9.23`, `lucide-react@1.88.0`, `@supabase/supabase-js@2.120.0`, `@supabase/ssr@0.12.7`, `clsx@2.1.1`, `tailwind-merge@3.7.3`, `zod@4.6.7`, `vitest@5.1.2`, `@playwright/test@1.65.2`, `supabase@3.5.0`.
- **Cross-Checked Web Sources (MEDIUM confidence):**
  - `react-leaflet` v5 React 19 peer dependency & `MapContainer` StrictMode/Leaflet 2.0 compatibility checks.
  - Tailwind CSS v4 `img { max-width: 100% }` Preflight conflict with Leaflet tiles and `.leaflet-container img { max-width: none !important; }` fix.
  - Next.js 16 `optimizePackageImports` built-in support for `lucide-react` and `@supabase/ssr` + `cacheComponents` `'use cache'` separation.

---
*Stack research for: Local Public Transportation Information & Route Assistance System (1BCP308)*
*Researched: 2026-12-06*
