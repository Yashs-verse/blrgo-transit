# Phase 1: Walking Prototype - Research

**Researched:** 2026-12-06
**Domain:** Multimodal Public Transit Web Application (Next.js 16 App Router + React 19 + Tailwind CSS v4 + Leaflet/OpenStreetMap + North-to-Central Bengaluru Corridor)
**Confidence:** HIGH (framework/tooling verified against installed workspace files and npm registry; Bengaluru corridor coordinates, routes, and fare slabs cross-checked against online transit/mapping sources)

## Project Constraints (from GEMINI.md)

Extracted from `GEMINI.md` (lines 1–160) with locked authority for planning and execution:

- **Tech Stack:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons; Mapping via OpenStreetMap + Leaflet (`leaflet`, `react-leaflet`) MUST load via `next/dynamic` with `{ ssr: false }` inside a Client Component (`GEMINI.md:13`, `58`).
- **Database Architecture:** Relational tables (`stops`, `routes`, `route_stops`) modeled identically in TypeScript (`src/data/transitData.ts`) in Phase 1 and PostgreSQL/Supabase in Phase 2 (`GEMINI.md:14`, `57`).
- **Strict Scope Guardrails (Public Transport First):** BMTC Bus & Namma Metro are always the primary hero routes; Rapido, Namma Yatri/Meter Auto, and Uber are strictly restricted to First/Last-Mile Connectors (`>1 km` or avoiding 2+ messy transfers) or Secondary Fair-Fare Fallbacks (`GEMINI.md:9`, `15`).
- **UI/Design:** Clean minimalist light theme with subtle glassmorphism; mobile-first responsive with desktop split-screen (planner & guide left, interactive Leaflet map right) (`GEMINI.md:16`, `89`).
- **No Dark Mode Override:** Do not keep `@media (prefers-color-scheme: dark)` in `src/app/globals.css` (`GEMINI.md:89`).
- **GSD Workflow:** Do not make direct repo edits outside a GSD workflow unless explicitly bypassed (`GEMINI.md:151`).

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **DATA-01** | Supabase-ready relational TypeScript models (`stops`, `routes`, `route_stops`) in `src/types/transit.ts` and 20–25 seeded North-to-Central Bengaluru stops with coordinates, landmarks, and 5 facility flags in `src/data/transitData.ts` | Verified relational schema mapping + 25 curated corridor stops with cited lat/lng coordinates, plain-English landmarks, and facility flags in `## Curated North-to-Central Bengaluru Corridor Specification` |
| **DATA-02** | 10–12 realistic BMTC Bus & Namma Metro routes with directional `route_stops` sequences, travel-time offsets, headways, and Bengaluru fare slabs | Verified 12-route corridor network (BMTC Ordinary, Vajra AC, KIA-9 Vayu Vajra, Namma Metro Green & Purple Lines) + verified BMTC/Metro fare slabs |
| **DATA-03** | Async `TransitRepository` abstraction so Phase 1 local seed and Phase 2 Supabase return identical normalized `TransitNetwork` structures | `src/lib/repositories/transitRepository.ts` + `localTransitRepo.ts` interface boundary verified compatible with Next.js 16 Server Component loading |
| **DISC-01** | Autocomplete origin/destination search with landmark aliases and one-tap swap | Client-side search index over stop `name`, `area`, `landmark`, and aliases inside `JourneyInputPanel` |
| **DISC-02** | "Use My Location" browser geolocation with graceful manual fallback and `>5 km` out-of-corridor notice | Two-step `navigator.geolocation.getCurrentPosition` (6s high-accuracy → 8s low-accuracy retry) + `>5 km` corridor geofence guard |
| **DISC-03** | Filter/sort routes by `Cheapest`, `Balanced`, or `Fewest Transfers` | Tier-preserving comparator inside `src/lib/transit/router.ts` (sorts within public transit tiers first) |
| **DISC-04** | One-tap newcomer quick-pick corridor presets | 4–5 curated corridor chips (*SVIT Gate → Majestic*, *Yelahanka → Manyata*, *Hebbal → MG Road*, *Rajanukunte → Indiranagar*) |
| **DISC-05** | Nearby stops ranked by Haversine distance (`1.35x` urban pedestrian detour), walk time, route badges, and facility icons | Pure `src/lib/transit/haversine.ts` formula (`Math.ceil((km * 1.35 * 1000) / 75)`) + Lucide facility/safety icon badges |
| **ROUT-01** | Public-Transport-First Direct & 1-Transfer Bus↔Bus / Bus↔Metro routing with directional stop slicing and hub walk buffers | Explicit directional forward/reverse sequence slicing + hub interchange walk edges (`Majestic Bus ↔ Metro`, `Tin Factory ↔ KR Puram Metro`) |
| **ROUT-02** | `Smart Hybrid` (first/last-mile Rapido/Auto/Uber connector) strictly when nearest stop `>1 km` away or avoiding 2+ transfers | Tier 3 eligibility gate in `router.ts` verifying `nearestStopDistanceKm > 1.0` (adjusted or raw — locked to consistent threshold) or `transfers >= 2` |
| **ROUT-03** | Collapsed `Secondary Fair-Fare Fallback` with Bengaluru RTA meter baseline (`₹36/2 km + ₹18/km`) only when no convenient direct transit exists | Verified Bengaluru RTA tariff (`₹36` base 2 km + `₹18/km`), collapsed UI section in `RouteResultsPanel`, never outranking Tier 1–2 |
| **ROUT-04** | Side-by-side comparison of ₹ cost, duration, transfer badge, visual mode chain, and savings vs. direct cab/auto | Pre-computed `totalFareInr`, `totalDurationMins`, `transferCount`, `modeChain[]`, and `savingsVsCabInr` per `JourneyOption` |
| **GUIDE-01** | Interactive OSM + Leaflet map (`next/dynamic` `{ ssr: false }`) with custom markers, color-coded polylines, auto viewport fit/resize | Client-boundary `MapPane.tsx` + `TransitMap.tsx` (`react-leaflet@^5.0.0`, `leaflet@^1.9.4`, `L.divIcon`, `ResizeObserver` `invalidateSize()`) |
| **GUIDE-02** | Plain-English Co-Pilot stop-by-stop checklist with landmarks, boarding/alighting cues, and hub interchange coaching | Pure `src/lib/transit/copilot.ts` generating step-by-step cards with "2 stops before alighting" cues and hub transfer guidance |
| **GUIDE-03** | `"Missed Bus / Stuck?"` one-tap reroute helper on active legs recalculating from current stop | `rerouteFromStop(currentStopId, missedRouteId, ...)` re-invoking `router.ts` and surfacing next bus/metro or fair fallback |
| **UIUX-01** | Clean minimalist LIGHT theme with subtle glassmorphism (`bg-white/80 backdrop-blur-md border-slate-200/80`) and zero dark-mode overrides | Strip `@media (prefers-color-scheme: dark)` from `src/app/globals.css`, enforce `color-scheme: light`, wrap `leaflet.css` in `@layer leaflet` |
| **UIUX-02** | Mobile-first responsive layout with desktop split-screen (`lg:grid` planner left, map right) and smooth mobile view toggle | Persistent single `<MapPane>` container toggled via responsive layout/visibility + `ResizeObserver` so Leaflet never unmounts |
</phase_requirements>

## Summary

Phase 1 delivers the complete interactive **Walking Prototype** locally with zero external backend dependencies while locking every schema, CSS, and Next.js 16 boundary needed for Phases 2 and 3. The workspace currently runs **Next.js `16.5.0`** (`cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS rule via `@tailwindcss/turbopack@4.3.3`) `[VERIFIED: package.json:11-18; next.config.ts:5-14]`, **React `19.3.1`** `[VERIFIED: package.json:13-14]`, and **Tailwind CSS `4.3.3`** `[VERIFIED: package.json:23]`. Its starter `src/app/globals.css` and `src/app/page.tsx` contain dark-mode defaults (`@media (prefers-color-scheme: dark)` and `dark:*` classes) `[VERIFIED: src/app/globals.css:15-20; src/app/page.tsx:5-6]` that MUST be removed immediately to satisfy `UIUX-01`.

The primary framework traps in Phase 1 are well-defined and preventable: (1) Next.js 16 explicitly forbids `next/dynamic(..., { ssr: false })` inside Server Components `[VERIFIED: node_modules/next/dist/docs/app/guides/lazy-loading.md:118-119]`, so `dynamic(() => import('./TransitMap'), { ssr: false })` must live at module scope inside a `'use client'` `MapPane.tsx`; (2) `react-leaflet@5.0.0` requires `leaflet@^1.9.4` (never `leaflet@2.0.0-beta.x`) `[VERIFIED: npm registry]`, and `<MapContainer>` must stay mounted across all 5 steps with `L.divIcon` / `<CircleMarker>` markers (avoiding Turbopack default PNG 404s and React 19 Strict Mode double-init errors); and (3) Tailwind CSS v4 Preflight (`img { max-width: 100% }`) breaks Leaflet tiles unless `leaflet/dist/leaflet.css` is imported inside a lower-precedence `@layer` (`@layer theme, base, leaflet, components, utilities;`) paired with `.leaflet-container img { max-width: none !important; }`.

On the domain side, we have verified geographic coordinates, realistic Bengaluru BMTC/Metro route paths, and current fare slabs (BMTC Ordinary `₹10–₹44`, Vajra AC `₹20–₹90`, KIA-9 Vayu Vajra airport corridor, Namma Metro `₹10–₹90` distance slabs with `5 min` peak / `10–15 min` off-peak headways, and Bengaluru RTA auto meter `₹36` for 2 km + `₹18/km`) to construct a cohesive **25-stop, 12-route North-to-Central Bengaluru network** with bidirectional sequence slicing and explicit hub walk edges (`Majestic Bus ↔ Metro`, `Tin Factory ↔ KR Puram Metro`).

**Primary recommendation:** Build Phase 1 bottom-up from canonical relational types (`src/types/transit.ts`) → verified 25-stop/12-route Bengaluru seed (`src/data/transitData.ts`) → pure TypeScript routing/Haversine/Co-Pilot engine (`src/lib/transit/*` verified by `vitest`) → light-mode CSS + `MapPane` (`ssr: false`) + 5-step `CommuterShell` split-screen UI, shipping a minimal vertical Walking Skeleton first before layering full search, filters, facility badges, and `"Missed Bus / Stuck?"` rerouting.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| **Corridor Catalog Loading (`stops`, `routes`, `route_stops`)** | **API / Backend** (`src/app/page.tsx` Server Component + `TransitRepository`) | — | Server Component loads normalized `TransitNetwork` (<30 KB) once via `getTransitNetwork()`, keeping Phase 1 local seed and Phase 2 Supabase identical without client DB credentials. |
| **Haversine Proximity, Graph Indexing & Tiered Multimodal Routing** | **Browser / Client** (`src/lib/transit/*` inside `CommuterShell`) | — | Pure TypeScript modules run deterministically in browser memory (<2 ms) with zero network latency on filter switches (`Cheapest` / `Balanced` / `Fewest Transfers`) or `"Missed Bus?"` rerouting. |
| **Geolocation ("Use My Location") & 5-Step Trip State** | **Browser / Client** (`CommuterShell` + `Step*` panels) | — | Browser `navigator.geolocation` requires client gesture context; trip state is ephemeral and zero-login (`Out of Scope`). |
| **Interactive OSM Map Rendering & Viewport Sync** | **Browser / Client** (`MapPane.tsx` via `next/dynamic({ ssr: false })` → `TransitMap.tsx`) | **CDN / Static** (`tile.openstreetmap.org`) | Leaflet accesses `window`/`document` at import time; Next.js 16 forbids `ssr: false` in Server Components. |
| **Minimalist Light Glassmorphism & Layer Cascade** | **Frontend Server (SSR) / CSS** (`src/app/globals.css`, `layout.tsx`) | **Browser / Client** | Light-only CSS custom properties and `@layer` cascade rules render consistently on initial SSR paint without dark-mode flash. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| **Next.js (App Router)** | `16.5.0` *(installed)* | Framework, Server Components, Turbopack bundling `[VERIFIED: package.json:12; next.config.ts:5-14]` | Already installed; `optimizePackageImports` handles `lucide-react` automatically; supports Phase 1 → Phase 2 repository swap. |
| **React & React DOM** | `19.3.1` *(installed)* | UI runtime `[VERIFIED: package.json:13-14]` | Already installed; matches `react-leaflet@5.0.0` `^19.0.0` peer contract. |
| **TypeScript** | `^5` *(installed)* | Strict type safety across DB schema mirror and routing engine `[VERIFIED: package.json:24; tsconfig.json:7]` | Already configured with `"strict": true` and `@/*` → `./src/*` `[VERIFIED: tsconfig.json:7,21-23]`. |
| **Tailwind CSS + `@tailwindcss/turbopack`** | `4.3.3` *(installed)* | Utility styling & glassmorphism `[VERIFIED: package.json:17,23; next.config.ts:7-14]` | Configured in `next.config.ts`; `@layer` cascade isolates `leaflet.css` cleanly from Preflight. |
| **leaflet** | `1.9.4` *(verified)* | Interactive map, polylines, `L.divIcon` markers `[VERIFIED: npm registry]` | Latest `1.x` stable (`react-leaflet@5.0.0` requires `^1.9.0`; `2.0.0-beta` breaks `L` global factory). |
| **react-leaflet** | `5.0.0` *(verified)* | React 19 declarative Leaflet components (`MapContainer`, `TileLayer`, `Polyline`, `Marker`, `CircleMarker`, `Popup`, `useMap`) `[VERIFIED: npm registry]` | Official React 19 release (`peerDependencies: react ^19.0.0, leaflet ^1.9.0`). |
| **lucide-react** | `1.88.0` *(verified)* [WARNING: flagged as `SUS` (`too-new`) — verify before using.] | Crisp transit & facility icons (`Bus`, `TrainFront`, `Footprints`, `Bike`, `Car`, `Navigation`, `ShieldCheck`, `Armchair`, `Lightbulb`, `Accessibility`, `ArrowUpDown`, `AlertTriangle`) `[VERIFIED: npm registry]` | Standard React 19 icon library, auto-optimized by Next.js 16; latest patch published `2026-12-05` triggers automated `too-new` flag. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **@types/leaflet** | `1.9.23` *(dev, verified)* [WARNING: flagged as `SUS` (`too-new`) — verify before using.] | Strict TypeScript definitions for `L.LatLngBounds`, `L.DivIcon`, `L.Map` `[VERIFIED: npm registry]` | Always in `devDependencies` for `TransitMap.tsx` and `MapViewportSync.tsx`. |
| **clsx** | `2.1.1` *(verified)* | Conditional class merging `[VERIFIED: npm registry]` | Dynamic glass card states, mode badges, active Co-Pilot checklist steps. |
| **tailwind-merge** | `3.7.3` *(verified)* [WARNING: flagged as `SUS` (`too-new`) — verify before using.] | Conflict-free Tailwind v4 utility merging `[VERIFIED: npm registry]` | Pair with `clsx` in `src/lib/cn.ts` for reusable glass UI primitives. |
| **vitest** | `5.1.2` *(dev, verified)* [WARNING: flagged as `SUS` (`too-new`) — verify before using.] | Fast TypeScript unit tests `[VERIFIED: npm registry; node_modules/next/dist/docs/app/guides/testing/vitest.md:33-48]` | Unit-testing `haversine.ts`, `graph.ts`, `router.ts` (bidirectional & guardrail tests), and `copilot.ts`. Node `v24.22.1` installed meets Vitest 5's `>=24.15` requirement. |
| **@types/node** | `^24` *(dev)* | Node 24 TypeScript definitions for Vitest 5 `[VERIFIED: node_modules/next/dist/docs/app/guides/testing/vitest.md:35,48]` | Replaces starter `"@types/node": "^20"` (`package.json:18`) when installing Vitest 5 on Node `v24.22.1`. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `react-leaflet@5.0.0` | Imperative `leaflet@1.9.4` (`useRef` + `useEffect`) | Imperative wrapper avoids React-Leaflet abstraction, but requires manual diffing for dynamic route polylines/markers/popups. `react-leaflet@5.0.0` supports React 19 natively and keeps map layers declarative. |
| `L.divIcon` + `<CircleMarker>` | `leaflet-defaulticon-compatibility` or `public/leaflet/` PNGs | Default PNG icons break under Turbopack unless copied to `public/`; `L.divIcon` + `<CircleMarker>` gives zero-asset-404 custom transit pins matching light glassmorphism. |
| `resolve.alias` in `vitest.config.mts` | Installing `vite-tsconfig-paths` | Using `fileURLToPath(new URL('./src', import.meta.url))` in `vitest.config.mts` resolves `@/*` with zero extra dev dependencies for pure Node engine tests. |

**Installation (after human verification checkpoint for `SUS`-flagged packages):**
```bash
npm install leaflet@1.9.4 react-leaflet@5.0.0 lucide-react@1.88.0 clsx@2.1.1 tailwind-merge@3.7.3
npm install -D @types/leaflet@1.9.23 vitest@5.1.2 @types/node@24
```

**Version verification (live `npm view` run 2026-12-06):**
- `leaflet`: `1.9.4` (no `postinstall` script)
- `react-leaflet`: `5.0.0` (no `postinstall` script)
- `lucide-react`: `1.88.0` (no `postinstall` script)
- `clsx`: `2.1.1` (no `postinstall` script)
- `tailwind-merge`: `3.7.3` (no `postinstall` script)
- `@types/leaflet`: `1.9.23` (no `postinstall` script)
- `vitest`: `5.1.2` (no `postinstall` script)

## Package Legitimacy Audit

Executed via `gsd-tools query package-legitimacy check --ecosystem npm` and cross-checked with `npm view <pkg> scripts.postinstall` on 2026-12-06:

| Package | Registry | Latest Publish Date | Weekly Downloads | Source Repo | Postinstall | Verdict | Disposition |
|---------|----------|---------------------|------------------|-------------|-------------|---------|-------------|
| `leaflet` (`1.9.4`) | npm | `2023-05-18` | `12,562,684` | `github.com/Leaflet/Leaflet` | none | `[OK]` | Approved |
| `react-leaflet` (`5.0.0`) | npm | `2024-12-14` | `8,626,725` | `github.com/PaulLeCam/react-leaflet` | none | `[OK]` | Approved |
| `clsx` (`2.1.1`) | npm | `2024-04-23` | `183,599,497` | `github.com/lukeed/clsx` | none | `[OK]` | Approved |
| `lucide-react` (`1.88.0`) | npm | `2026-12-05` | `147,196,034` | `github.com/lucide-icons/lucide` | none | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before install |
| `tailwind-merge` (`3.7.3`) | npm | `2026-12-01` | `122,018,023` | `github.com/dcastil/tailwind-merge` | none | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before install |
| `@types/leaflet` (`1.9.23`) | npm | `2026-11-25` | `10,450,264` | `github.com/DefinitelyTyped/DefinitelyTyped` | none | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before install |
| `vitest` (`5.1.2`) | npm | `2026-11-25` | `201,772,659` | `github.com/vitest-dev/vitest` | none | `[SUS]` (`too-new`) | Flagged — planner must add `checkpoint:human-verify` before install |

**Packages removed due to `[SLOP]` verdict:** None.
**Packages flagged as suspicious `[SUS]`:** `lucide-react`, `tailwind-merge`, `@types/leaflet`, `vitest`. Note: All four have 10M–201M weekly downloads, established official GitHub repositories, and empty `scripts.postinstall`; the `SUS` verdict is triggered purely by recent patch release dates (`too-new` within <14 days of 2026-12-06). Per the Package Legitimacy Gate protocol, the planner MUST insert a `checkpoint:human-verify` gate before running `npm install` on these four packages (or pin slightly older mature patch versions such as `lucide-react@1.0.0` / `tailwind-merge@3.4.0` if preferred).

## Curated North-to-Central Bengaluru Corridor Specification

### 1. Verified 25-Stop Corridor Dataset (`DATA-01`)

All coordinates below are verified from geographic mapping sources `[CITED: mapcarta.com / geoview.info / wikipedia.org / latitude.to]` (see `## Sources`). Facility flags (`shelter`, `seating`, `lighting`, `metro_interchange`, `wheelchair_access`) and plain-English landmarks are curated for newcomer clarity; verify/adjust any micro-bay landmark phrasing during execution if needed (`[ASSUMED]` for exact micro-shelter hardware flags at secondary roadside stops).

| # | `id` | Stop Name | Area | `lat` | `lng` | Plain-English Landmark | Interchange | Facilities (`S`/`Se`/`L`/`M`/`W`) |
|---|------|-----------|------|-------|-------|------------------------|-------------|------------------------------------|
| 1 | `rajanukunte` | Rajanukunte | North (Doddaballapura Rd) | `13.1754` | `77.5656` | Opposite Rajanukunte Bus Shelter & Railway Gate, Doddaballapura Main Rd | `false` | `S, Se, L` |
| 2 | `svit-gate` | SVIT Gate (Sai Vidya Institute) | Rajanukunte | `13.1676` | `77.5586` | Main Sai Vidya Institute college arch gate on Doddaballapura Rd | `false` | `S, L` |
| 3 | `yelahanka-new-town` | Yelahanka New Town | Yelahanka | `13.0957` | `77.5790` | Beside Yelahanka New Town Shopping Complex & 5th Phase Bus Terminal | `true` | `S, Se, L, W` |
| 4 | `yelahanka-old-town` | Yelahanka Old Town (NES) | Yelahanka | `13.1010` | `77.5948` | Near Yelahanka Police Station & NES Circle on Bellary Rd | `true` | `S, Se, L, W` |
| 5 | `kogilu-cross` | Kogilu Cross | Yelahanka / NH-44 | `13.1041` | `77.6008` | Below Kogilu Cross Flyover on Airport Rd (NH-44) | `false` | `S, L` |
| 6 | `jakkur` | Jakkur Aerodrome | Jakkur / NH-44 | `13.0785` | `77.6069` | Opposite Jakkur Flying Club main gate on Bellary Rd (NH-44) | `false` | `S, L` |
| 7 | `gkvk` | GKVK / Byatarayanapura | Byatarayanapura / NH-44 | `13.0731` | `77.5930` | Opposite GKVK University Main Gate & Jakkur Cross pedestrian underpass | `false` | `S, Se, L` |
| 8 | `hebbal` | Hebbal / Esteem Mall | Hebbal (NH-44 × ORR) | `13.0324` | `77.5992` | Opposite Esteem Mall skywalk & below Hebbal Flyover bus bays | `true` | `S, Se, L, W` |
| 9 | `manyata-tech-park` | Manyata Tech Park | Nagavara (ORR) | `13.0448` | `77.6221` | Opposite Manyata Embassy Business Park Gate 2 skywalk (ORR) | `false` | `S, Se, L, W` |
| 10 | `nagawara` | Nagawara Junction | Nagavara (ORR) | `13.0350` | `77.6235` | Near Nagawara Signal & Elements Mall junction (ORR) | `true` | `S, Se, L` |
| 11 | `kalyan-nagar` | Kalyan Nagar (Babusapalya) | Kalyan Nagar (ORR) | `13.0244` | `77.6430` | Below Kalyan Nagar ORR flyover bus bay | `false` | `S, Se, L` |
| 12 | `tin-factory` | Tin Factory (KR Puram) | Dooravani Nagar / OMR | `12.9969` | `77.6692` | Below Tin Factory Flyover at Old Madras Rd × ORR junction | `true` | `S, Se, L` |
| 13 | `kr-puram-metro` | KR Puram Metro | Krishnarajapura | `13.0000` | `77.6775` | Krishnarajapura Metro Station concourse & Railway footbridge | `true` | `S, Se, L, M, W` |
| 14 | `bel-circle` | BEL Circle | Vidyaranyapura / Jalahalli | `13.0464` | `77.5567` | Near BEL Circle signal & Bharat Electronics main gate | `false` | `S, Se, L` |
| 15 | `yeshwantpur-metro` | Yeshwantpur Metro / TTMC | Yeshwantpur | `13.0232` | `77.5499` | Yeshwantpur Green Line Metro entrance & adjacent TTMC Bus Terminal | `true` | `S, Se, L, M, W` |
| 16 | `iisc-sadashivanagar` | IISc / Sadashivanagar | Malleswaram / Mathikere | `13.0198` | `77.5661` | Opposite IISc Main Gate at Prof. CNR Rao Circle | `false` | `S, Se, L` |
| 17 | `mantri-square-metro` | Mantri Square Sampige Rd Metro | Malleswaram | `12.9905` | `77.5708` | Direct Metro exit beside Mantri Square Mall, Sampige Rd | `false` | `S, Se, L, M, W` |
| 18 | `mekhri-circle` | Mekhri Circle | Sadashivanagar / Palace Grounds | `13.0197` | `77.5840` | Below Mekhri Circle underpass beside Palace Grounds gate | `true` | `S, Se, L` |
| 19 | `cantonment` | Bengaluru Cantonment | Vasanth Nagar | `12.9937` | `77.5980` | Opposite Cantonment Railway Station main porch | `false` | `S, Se, L, W` |
| 20 | `shivajinagar` | Shivajinagar Bus Station | Shivajinagar (CBD) | `12.9855` | `77.6055` | Shivajinagar TTMC bus bays near Russell Market | `true` | `S, Se, L, W` |
| 21 | `majestic-bus` | Majestic Bus Stand (KBS) | Majestic (CBD) | `12.9782` | `77.5722` | Kempegowda Bus Station (KBS) Platforms 1–24 opposite City Railway | `true` | `S, Se, L, W` |
| 22 | `majestic-metro` | Majestic Metro (Kempegowda) | Majestic (CBD) | `12.9757` | `77.5728` | Nadaprabhu Kempegowda Metro Station (Green ↔ Purple Underground Hub) | `true` | `S, Se, L, M, W` |
| 23 | `cubbon-park-metro` | Vidhana Soudha / Cubbon Park Metro | CBD / Raj Bhavan Rd | `12.9811` | `77.5969` | Cubbon Park Metro entrance near GPO & Vidhana Soudha | `false` | `S, Se, L, M, W` |
| 24 | `mg-road-metro` | MG Road Metro | MG Road (CBD) | `12.9755` | `77.6068` | MG Road Metro entrance beside Boulevard & Anil Kumble Circle | `true` | `S, Se, L, M, W` |
| 25 | `indiranagar-metro` | Indiranagar Metro | Indiranagar (East CBD) | `12.9786` | `77.6388` | Indiranagar Metro Station on CMH Rd near 100 Feet Rd junction | `false` | `S, Se, L, M, W` |

*Legend: `S` = `has_shelter`, `Se` = `has_seating`, `L` = `has_lighting`, `M` = `is_metro_interchange` / `metro_interchange`, `W` = `is_wheelchair_accessible`.*

### 2. Verified 12-Route Network (`DATA-02`)

Every route below is bidirectional in `router.ts` (forward sequence `1..N` and reverse `N..1` sliced cleanly) and reflects real Bengaluru corridors `[CITED: bangalorecitybus.in / moovitapp.com / bengalurumetro.in / airportbus.in]`:

| # | `id` | `code` | Mode / Tier | Headway (min) | Directional Stop Sequence (`stop_sequence: 1..N`) | Typical Full-Corridor Time & Fare Slab |
|---|------|--------|-------------|---------------|----------------------------------------------------|----------------------------------------|
| 1 | `bmtc-285m` | `285-M` | BMTC Ordinary (`bus`) | `15` | `rajanukunte` → `svit-gate` → `yelahanka-new-town` → `yelahanka-old-town` → `kogilu-cross` → `jakkur` → `gkvk` → `hebbal` → `mekhri-circle` → `majestic-bus` | ~68 min, `₹10–₹40` |
| 2 | `bmtc-284` | `284` | BMTC Ordinary (`bus`) | `12` | `yelahanka-old-town` → `kogilu-cross` → `jakkur` → `gkvk` → `hebbal` → `mekhri-circle` → `majestic-bus` | ~48 min, `₹10–₹30` |
| 3 | `bmtc-kia9` | `KIA-9` | Vayu Vajra AC (`bus`) | `18` | `kogilu-cross` → `jakkur` → `hebbal` → `mekhri-circle` → `majestic-bus` | ~40 min, `₹50–₹140` (AC corridor slab; full airport→KBS is `₹290`) |
| 4 | `bmtc-401k` | `401-K` | BMTC Ordinary (`bus`) | `15` | `yelahanka-old-town` → `yelahanka-new-town` → `bel-circle` → `yeshwantpur-metro` | ~38 min, `₹10–₹25` |
| 5 | `bmtc-276` | `276` | BMTC Ordinary (`bus`) | `15` | `yelahanka-new-town` → `bel-circle` → `yeshwantpur-metro` → `iisc-sadashivanagar` → `majestic-bus` | ~52 min, `₹10–₹30` |
| 6 | `bmtc-500d` | `500-D` | BMTC Ordinary (`bus`) | `10` | `hebbal` → `manyata-tech-park` → `nagawara` → `kalyan-nagar` → `tin-factory` | ~35 min, `₹10–₹25` |
| 7 | `bmtc-v500d` | `V-500D` | BMTC Vajra AC (`bus`) | `14` | `yelahanka-new-town` → `hebbal` → `manyata-tech-park` → `nagawara` → `kalyan-nagar` → `tin-factory` | ~48 min, `₹20–₹60` |
| 8 | `bmtc-290e` | `290-E` | BMTC Ordinary (`bus`) | `15` | `yelahanka-old-town` → `kogilu-cross` → `nagawara` → `cantonment` → `shivajinagar` | ~50 min, `₹10–₹30` |
| 9 | `bmtc-282` | `282` | BMTC Ordinary (`bus`) | `16` | `hebbal` → `mekhri-circle` → `cantonment` → `shivajinagar` → `mg-road-metro` | ~32 min, `₹10–₹25` |
| 10 | `bmtc-315` | `315` | BMTC Ordinary (`bus`) | `10` | `majestic-bus` → `cubbon-park-metro` → `mg-road-metro` → `indiranagar-metro` → `tin-factory` | ~42 min, `₹10–₹25` |
| 11 | `metro-green` | `GREEN-LINE` | Namma Metro (`metro`) | `5` | `yeshwantpur-metro` → `mantri-square-metro` → `majestic-metro` | ~14 min, `₹10–₹30` |
| 12 | `metro-purple` | `PURPLE-LINE` | Namma Metro (`metro`) | `5` | `majestic-metro` → `cubbon-park-metro` → `mg-road-metro` → `indiranagar-metro` → `kr-puram-metro` | ~28 min, `₹10–₹50` |

### 3. Explicit Hub Interchange Walk Edges

Modeled in `src/lib/transit/graph.ts` (never assume `0 min` teleport between physically separate bus terminals and metro stations):
1. `majestic-bus` ↔ `majestic-metro`: `400 m` pedestrian subway / skywalk, `6 min` walk — *"Take the underground subway from KBS Platform 1–4 directly into Kempegowda Metro concourse."*
2. `tin-factory` ↔ `kr-puram-metro`: `950 m` footbridge / ORR sidewalk, `11 min` walk — *"Use the KR Puram skywalk/footpath east from Tin Factory Flyover to KR Puram Metro entrance."*
3. Note: `yeshwantpur-metro`, `cubbon-park-metro`, `mg-road-metro`, and `indiranagar-metro` sit directly adjacent to their roadside bus bays (`0–80 m`, modeled as `2 min` same-hub platform transfer buffer).

### 4. Verified Bengaluru Fare Formulas (Phase 1 Pure Engine)

- **BMTC Ordinary Bus:** Distance-slab / stage fare starting at `₹10` up to `₹44` (`Math.min(44, Math.max(10, 10 + Math.floor(distKm / 3) * 5))`) `[CITED: southmatters.com / vijaykarnataka.com]`.
- **BMTC Vajra AC (`V-500D`):** Starting at `₹20` up to `₹90` (`Math.min(90, Math.max(20, 20 + Math.floor(distKm / 3) * 10))`) `[CITED: vijaykarnataka.com / indiatimes.com]`.
- **BMTC Vayu Vajra (`KIA-9`):** Corridor airport-shuttle fare slab (`₹50` minimum corridor hop, scaling by distance up to `₹290` full airport) `[CITED: airportbus.in]`.
- **Namma Metro (`GREEN-LINE` / `PURPLE-LINE`):** Official distance slabs `[CITED: bengalurumetro.in]`:
  - `0–2 km`: `₹10`, `2–4 km`: `₹20`, `4–6 km`: `₹30`, `6–8 km`: `₹40`, `8–10 km`: `₹50`, `10–15 km`: `₹60`, `15–20 km`: `₹70`, `20–25 km`: `₹80`, `>25 km`: `₹90`. (NCMC/Smart Card gives 5% peak / 10% off-peak discount; zero extra charge for Green ↔ Purple interchange at Majestic).
- **Bengaluru RTA Auto Meter Baseline (Fallback & Fair-Fare Benchmark):** `₹36` for first `2 km` + `₹18/km` thereafter (`1.5x` night surcharge 10 PM–5 AM) `[CITED: newindianexpress.com / cardekho.com]`.
- **Rapido Bike-Taxi Reference (Connector `>1 km` / Fallback):** `~₹15` base + `~₹10–₹15/km` (`~₹45–₹65` for 10 km) `[CITED: grabon.in / karcompare.in]`.
- **Uber Go Cab Reference (`savingsVsCabInr` & Fallback):** `~₹60` base + `~₹22/km` effective (`~₹150–₹200` for 10 km) `[CITED: karcompare.in / indianexpress.com]`.

### 5. Curated Newcomer Quick-Pick Corridor Presets (`DISC-04`)

1. **SVIT Gate → Majestic Bus Stand** (Direct `285-M` student commute)
2. **Yelahanka New Town → Manyata Tech Park** (Direct `V-500D` or 1-transfer `284`/`500-D` tech park commute)
3. **Hebbal / Esteem Mall → MG Road Metro** (Direct `282` vs 1-transfer Bus+Metro)
4. **Rajanukunte → Indiranagar Metro** (Long-corridor `285-M` + `Purple Line` Bus↔Metro showcase)
5. **Yeshwantpur Metro → Tin Factory** (`Green` + `Purple` Metro + walk/Bus `315` cross-city showcase)

## Architecture Patterns

### System Architecture Diagram

```
[Server: src/app/page.tsx]
        │  async getTransitNetwork() via TransitRepository (localTransitRepo in Phase 1)
        ▼
[Client: CommuterShell ('use client')] ◄─── Browser Geolocation / Quick-Pick / Autocomplete
        │
        ├──► [Pure Engine: src/lib/transit/] (haversine → graph → router → copilot)
        │         ├── Tier 1: Direct Bus / Metro
        │         ├── Tier 2: 1-Transfer (Bus↔Bus, Bus↔Metro, Metro↔Metro)
        │         ├── Tier 3: Smart Hybrid (>1 km walk OR avoids 2+ transfers)
        │         └── Tier 4: Secondary Fair-Fare Fallback (collapsed, RTA meter baseline)
        │
        ├──► [Left Pane: 5-Step Light Glassmorphism Planner & Co-Pilot]
        │         └── "Missed Bus / Stuck?" ──► re-invokes router.ts from currentStopId
        │
        └──► [Right Pane: MapPane ('use client' + dynamic ssr:false)]
                  └── Persistent <MapContainer> (L.divIcon pins, Polylines, ResizeObserver)
```

### Recommended Project Structure

```
src/
├── app/
│   ├── globals.css                    # @layer theme, base, leaflet, components, utilities; light-only
│   ├── layout.tsx                     # Root layout, color-scheme: light, Geist fonts, metadata
│   └── page.tsx                       # Async Server Component: loads TransitNetwork via repo
├── types/
│   └── transit.ts                     # Canonical Stop, Route, RouteStop, TransitNetwork, JourneyOption, CoPilotStep
├── data/
│   └── transitData.ts                 # 25 North-to-Central Bengaluru stops + 12 routes + routeStops
├── lib/
│   ├── cn.ts                          # clsx + tailwind-merge helper
│   ├── repositories/
│   │   ├── transitRepository.ts       # TransitRepository interface + getTransitNetwork()
│   │   └── localTransitRepo.ts        # Phase 1 adapter returning normalized transitData.ts
│   └── transit/
│       ├── haversine.ts               # haversineKm(), estimateWalkMins() (1.35x detour), findNearbyStops()
│       ├── graph.ts                   # buildTransitGraph() + hub walk edges
│       ├── router.ts                  # planJourneys(), rerouteFromStop(), RTA/cab benchmarks
│       ├── copilot.ts                 # buildCoPilotSteps() with plain-English landmarks & cues
│       └── __tests__/                 # Vitest specs for bidirectional routes, guardrails, reroute
└── components/
    ├── CommuterShell.tsx              # 5-step state coordinator, desktop split-screen & mobile toggle
    ├── map/
    │   ├── MapPane.tsx                # 'use client' dynamic(() => import('./TransitMap'), { ssr: false })
    │   ├── TransitMap.tsx             # Persistent <MapContainer>, custom L.divIcon, Polylines, Popups
    │   ├── MapViewportSync.tsx        # useMap() ResizeObserver invalidateSize() + fitBounds/flyTo
    │   └── MapSkeleton.tsx            # Light glassmorphism map placeholder
    └── planner/
        ├── StepStepper.tsx            # 5-step progress indicator
        ├── JourneyInputPanel.tsx      # Step 1: Autocomplete, Swap, GPS, Presets, Filter
        ├── NearbyStopsPanel.tsx       # Step 2: Walk time, route badges, facility badges, >1 km prompt
        ├── RouteResultsPanel.tsx      # Step 3 & 4: Tiered cards, mode chain, ₹ compare, collapsed fallback
        └── CoPilotGuidePanel.tsx      # Step 5: Stop-by-stop checklist + "Missed Bus / Stuck?" rerouter
```

### Pattern 1: Walking Skeleton (`SKELETON.md`) & Wave/Task Breakdown Implications for `gsd-planner`

Because Phase 1 covers 17 requirements across data, pure routing, Leaflet/Tailwind v4 integration, and a 5-step UI, the planner should sequence Phase 1 into **3 clean waves** starting with a verifiable **Walking Skeleton** before layering full UX features:

- **Wave 1 — Core Data & Pure Transit Engine (Zero UI / Zero Browser Dependencies):**
  1. `src/types/transit.ts` + `src/data/transitData.ts` (`DATA-01`, `DATA-02`): 25 verified stops, 12 bidirectional routes, cumulative `mins_from_start` & `distance_from_start_km`.
  2. `src/lib/repositories/transitRepository.ts` + `localTransitRepo.ts` (`DATA-03`).
  3. `src/lib/transit/haversine.ts`, `graph.ts`, `router.ts`, `copilot.ts` (`DISC-05`, `ROUT-01`..`ROUT-04`, `GUIDE-02`, `GUIDE-03`).
  4. `vitest.config.mts` + comprehensive unit tests in `src/lib/transit/__tests__/` testing North↔Central bidirectional slicing, `1.35x` walk detours, `>1 km` `Smart Hybrid` gating, `Secondary Fair-Fare Fallback` suppression when direct/1-transfer exists, and `"Missed Bus / Stuck?"` rerouting.
  - *Note:* Per Package Legitimacy Gate, insert a `checkpoint:human-verify` gate before `npm install` of the 4 `SUS`-flagged packages (`lucide-react`, `tailwind-merge`, `@types/leaflet`, `vitest`).

- **Wave 2 — Walking Skeleton UI + Leaflet/Tailwind v4 Foundation (Proves SSR, Build & Map Mount Early):**
  1. Light-theme `src/app/globals.css` (`@layer` Leaflet fix + strip starter `@media (prefers-color-scheme: dark)`), `src/app/layout.tsx` (`color-scheme: light`), `src/lib/cn.ts` (`UIUX-01`).
  2. `MapSkeleton.tsx` → `MapViewportSync.tsx` → `TransitMap.tsx` → `MapPane.tsx` (`next/dynamic` `{ ssr: false }` inside `'use client'`) (`GUIDE-01`).
  3. Minimal `CommuterShell.tsx` + `src/app/page.tsx` wired end-to-end with one preset (*SVIT Gate → Majestic*), proving `npm run build` passes cleanly under Next.js `16.5.0` (`cacheComponents: true` + `@tailwindcss/turbopack@4.3.3`) with zero `ssr: false` or Leaflet CSS errors.

- **Wave 3 — Full 5-Step Commuter Flow & Polish:**
  1. `StepStepper.tsx` + `JourneyInputPanel.tsx` (`DISC-01`..`DISC-04`: autocomplete with landmark aliases, swap, two-step GPS with `>5 km` out-of-corridor notice, 5 Quick-Pick presets, 3-way filter).
  2. `NearbyStopsPanel.tsx` (`DISC-05`: ranked stops, `1.35x` walk times, BMTC/Metro badges, 5 Lucide facility/safety icons, `>1 km` connector notice).
  3. `RouteResultsPanel.tsx` (`ROUT-01`..`ROUT-04`: Tier 1/2 Hero cards, Tier 3 Smart Hybrid badge, collapsed Tier 4 Fair-Fare Fallback with RTA meter `₹36 + ₹18/km`, mode chain & `Saves ₹X vs cab`).
  4. `CoPilotGuidePanel.tsx` (`GUIDE-02`, `GUIDE-03`: stop-by-stop checklist, boarding/alighting countdown cues, hub transfer coaching, `"Missed Bus / Stuck?"` rerouter) + mobile view toggle (`UIUX-02`).

### Anti-Patterns to Avoid
- **Putting `dynamic(..., { ssr: false })` in `src/app/page.tsx`:** Explicitly banned in Next.js 16 Server Components `[VERIFIED: node_modules/next/dist/docs/app/guides/lazy-loading.md:118-119]`.
- **Unlayered `import 'leaflet/dist/leaflet.css'` in `TransitMap.tsx`:** Unlayered CSS overrides Tailwind v4 `@layer utilities`, warping layout/overlays; always import via `@layer leaflet` in `globals.css`.
- **Unmounting `<MapContainer>` across Steps 1–5:** Causes tile flashes and React 19 Strict Mode `"Map container is already initialized"` errors; keep one `<MapContainer>` mounted and toggle mobile visibility via CSS + `ResizeObserver`.
- **Undirected `route_stops` matching without reverse slicing:** Causes `Majestic → Yelahanka` return trips to fail or display Co-Pilot stops in reverse order.
- **Sorting ride-hailing on raw duration/cost alongside buses:** Violates `GEMINI.md` Public-Transport-First guardrail (`ROUT-01`..`ROUT-03`).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Interactive slippy map, pan/zoom, polyline layers | Custom SVG/Canvas map renderer | `leaflet@1.9.4` + `react-leaflet@5.0.0` | Tile projection, touch gestures, `fitBounds`, and popups require battle-tested geospatial projection. |
| Marker icon PNG path hacking | `leaflet-defaulticon-compatibility` or CDN `unpkg.com` PNGs | `L.divIcon` + `<CircleMarker>` | Eliminates Turbopack asset-hashing 404s and offline/3G CDN failures. |
| Tailwind class conflict resolution | String template concatenation | `clsx@2.1.1` + `tailwind-merge@3.7.3` (`cn()`) | Prevents Tailwind v4 specificity bugs on reusable glass card states. |
| Transit & facility icons | Custom raw `<svg>` paths for 15+ icons | `lucide-react@1.88.0` | Auto-tree-shaken by Next.js 16 `optimizePackageImports`; consistent stroke weights. |

**Key insight:** Custom solutions belong strictly in the **domain engine** (`src/lib/transit/` — Haversine `1.35x` walk math, tiered Bengaluru routing guardrails, plain-English Co-Pilot generator), never in map rendering or UI iconography.

## Common Pitfalls

### Pitfall 1: `next/dynamic({ ssr: false })` in Server Component & `cacheComponents: true` `<Activity>`
- **What goes wrong:** Placing `ssr: false` in `page.tsx` fails compilation `[VERIFIED: node_modules/next/dist/docs/app/guides/lazy-loading.md:118-119]`. Additionally, `next.config.ts:5` enables `cacheComponents: true`, which uses React `<Activity mode="hidden">` to preserve route state and re-run effects without unmounting DOM `[VERIFIED: node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md:47-55]`.
- **How to avoid:** Hoist `dynamic(() => import('./TransitMap'), { ssr: false })` to module scope inside `'use client'` `MapPane.tsx`, keep `<MapContainer>` mounted once, and attach a `ResizeObserver` inside `MapViewportSync.tsx` calling `map.invalidateSize()`.

### Pitfall 2: Starter Dark-Mode Leakage & Tailwind v4 Preflight Tile Distortion
- **What goes wrong:** `src/app/globals.css:15-20` defines `@media (prefers-color-scheme: dark)` (`--background: #0a0a0a`), and `src/app/page.tsx:5-6` uses `dark:bg-black` `[VERIFIED: src/app/globals.css:15-20; src/app/page.tsx:5-6]`. Leaving dark media queries breaks `UIUX-01` on dark-mode phones. Meanwhile, Tailwind v4 Preflight sets `img { max-width: 100%; }` which squishes OSM tiles.
- **How to avoid:** Replace `globals.css` with explicit `@layer theme, base, leaflet, components, utilities;`, import `leaflet/dist/leaflet.css` in `layer(leaflet)`, override `.leaflet-container img { max-width: none !important; max-height: none !important; }`, remove `@media (prefers-color-scheme: dark)`, and set `color-scheme: light` on `<html>`.

### Pitfall 3: Turbopack CSS Asset Loader Check (`@tailwindcss/turbopack@4.3.3`)
- **What goes wrong:** `next.config.ts:7-14` explicitly binds `"*.css"` to `@tailwindcss/turbopack` `[VERIFIED: next.config.ts:7-14]`. Importing `leaflet/dist/leaflet.css` could trigger relative image `url(...)` resolution edge cases in Turbopack during `next build`.
- **How to avoid:** Run `npm run build` immediately in Wave 2 after wiring `globals.css` + `MapPane.tsx` so any Turbopack CSS `url(...)` issue is caught early before building Step 1–5 panels.

### Pitfall 4: Reverse-Direction Stop Slicing & Teleport Transfers
- **What goes wrong:** Slicing `routeStops` assuming `origOrder < destOrder` returns zero routes on `Majestic → Yelahanka` return trips or prints Co-Pilot stops backward. Assuming `0 min` transfer between `Majestic Bus Stand` and `Majestic Metro` ignores the ~400 m subway walk.
- **How to avoid:** In `router.ts`, support both `origIdx < destIdx` (forward) and `origIdx > destIdx` (reverse, slicing in reverse order) when `route.isBidirectional` is true, and query explicit `HUB_WALK_EDGES` during 1-transfer join evaluation.

### Pitfall 5: Geolocation Timeout Indoors & Out-of-Corridor Snapping
- **What goes wrong:** `enableHighAccuracy: true` times out indoors/under Hebbal flyover; users outside Bengaluru get snapped to a stop 25 km away with a `"300 min walk"`.
- **How to avoid:** Use a 6s high-accuracy attempt → automatic 8s `enableHighAccuracy: false` retry → graceful manual fallback banner, plus a `>5 km` corridor geofence warning (`DISC-02`).

### Pitfall 6: Excessive `backdrop-blur` Scroll Jank on Mobile
- **What goes wrong:** Applying `backdrop-blur-xl` to 15+ stacked list cards over a live Leaflet canvas drops mobile scroll below 30 fps.
- **How to avoid:** Use `bg-white/80 backdrop-blur-md` on primary floating headers/steppers/overlays (`z-[1000]`) and crisp `bg-white/92` with light `border-slate-200/80 shadow-sm` on dense scrollable stop/route cards.

## Code Examples

### 1. Light-Only `src/app/globals.css` with Tailwind v4 `@layer` + Leaflet Fix
```css
/* Replaces starter src/app/globals.css (strips @media (prefers-color-scheme: dark)) */
@layer theme, base, leaflet, components, utilities;

@import "tailwindcss";
@import "leaflet/dist/leaflet.css" layer(leaflet);

:root {
  color-scheme: light;
  --background: #f8fafc;
  --foreground: #0f172a;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}

@layer base {
  body {
    background: var(--background);
    color: var(--foreground);
    font-family: var(--font-geist-sans), system-ui, sans-serif;
  }

  .leaflet-container img,
  .leaflet-tile {
    max-width: none !important;
    max-height: none !important;
  }
}
```

### 2. Next.js 16 Client-Side Map Boundary (`src/components/map/MapPane.tsx`)
```tsx
// Source: Verified against node_modules/next/dist/docs/app/guides/lazy-loading.md:52-94
'use client';

import dynamic from 'next/dynamic';
import MapSkeleton from './MapSkeleton';
import type { TransitMapProps } from './TransitMap';

const TransitMap = dynamic(() => import('./TransitMap'), {
  ssr: false,
  loading: () => <MapSkeleton />,
});

export default function MapPane(props: TransitMapProps) {
  return <TransitMap {...props} />;
}
```

### 3. Map Resize & Viewport Sync (`src/components/map/MapViewportSync.tsx`)
```tsx
'use client';

import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import type { LatLngTuple } from 'leaflet';

export function MapViewportSync({ boundsPoints }: { boundsPoints: LatLngTuple[] }) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (boundsPoints.length === 1) {
      map.flyTo(boundsPoints[0], 14, { duration: 0.5 });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [40, 40], maxZoom: 15 });
    }
  }, [map, boundsPoints]);

  return null;
}
```

### 4. Vitest Config for Pure Engine Tests (`vitest.config.mts`)
```ts
// Compatible with Node v24.22.1 & vitest@5.1.2 (node_modules/next/dist/docs/app/guides/testing/vitest.md)
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/lib/**/*.test.ts'],
  },
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `react-leaflet@4.x` (React 18) | `react-leaflet@5.0.0` (React 19) | Dec 2024 | Clean install with React `19.3.1` without `--legacy-peer-deps`; requires `leaflet@^1.9.4` (avoid `2.0.0-beta`). |
| Unlayered `import 'leaflet/dist/leaflet.css'` | `@layer theme, base, leaflet, components, utilities;` + `layer(leaflet)` | Tailwind CSS v4 | Prevents unlayered vendor CSS from overriding Tailwind utilities and preserves tile sizing. |
| `leaflet-defaulticon-compatibility` | Custom `L.divIcon` / `<CircleMarker>` | Next.js Turbopack | Avoids unmaintained wrapper and Turbopack image-asset hashing 404s. |

**Deprecated/outdated:**
- `leaflet-defaulticon-compatibility@0.1.2`: Unmaintained since July 2023; use `L.divIcon` / `<CircleMarker>`.
- `@media (prefers-color-scheme: dark)` starter block in `globals.css`: Outdated template default violating `UIUX-01`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Micro-facility flags (`has_shelter`, `has_seating`, `has_lighting`, `is_wheelchair_accessible`) for secondary roadside stops (`svit-gate`, `kogilu-cross`, `jakkur`, `kalyan-nagar`, `bel-circle`, `iisc-sadashivanagar`) are assigned from typical Bengaluru arterial stop conditions rather than a physical field survey. | Curated Corridor Spec | Low — flags are informational newcomer hints (`DISC-05`) and easily updated in `transitData.ts` / Phase 2 DB. |
| A2 | Intermediate cumulative `mins_from_start` offsets between consecutive BMTC stops along NH-44 and ORR (and `KIA-9` partial-corridor slab fares such as `₹50–₹140` vs full airport `₹290`) are deterministic representative averages rather than live BMTC stage-chart lookups. | Curated Corridor Spec | Low — Phase 1 uses deterministic estimates with frequency windows; exact stage tables are out of v1 scope (`Out of Scope`). |
| A3 | Rapido Bike-Taxi (`₹15` base + `₹12/km`) and Uber Go (`₹60` base + `₹22/km`) benchmark constants approximate dynamic app pricing for `Smart Hybrid` & `savingsVsCabInr` comparison badges. | Curated Corridor Spec | Low — labeled transparently as reference estimates (`ROUT-03`, `ROUT-04`), never live ride quotes. |
| A4 | Canonical `>1 km` `Smart Hybrid` threshold (`ROUT-02`) uses raw Haversine distance (or adjusted `1.35x` walk distance — planner/executor must pick one consistently and cover it in Vitest). | Architecture Patterns | Low — locking one consistent threshold in `haversine.ts` and `router.ts` ensures predictable behavior. |

## Open Questions

1. **Turbopack `@tailwindcss/turbopack@4.3.3` + `leaflet.css` `url(...)` resolution during `next build`**
   - What we know: `next.config.ts:7-14` routes `*.css` through `@tailwindcss/turbopack`. `leaflet/dist/leaflet.css` references relative `.png` image URLs (`layers.png`, `marker-icon.png`) for Leaflet's default layer control/icons.
   - What's unclear: Whether `@tailwindcss/turbopack@4.3.3` resolves or errors on those relative URLs during production `next build`.
   - Recommendation: Make `npm run build` the explicit verification gate at the end of Wave 2 (Walking Skeleton). If `@tailwindcss/turbopack` rejects relative PNG `url(...)` inside `leaflet.css`, import `leaflet.css` via `public/vendor/leaflet.css` or strip unused default control icon references while keeping `L.divIcon` markers.

2. **`>1 km` Smart Hybrid Threshold: Raw Haversine vs. `1.35x` Adjusted Distance**
   - What we know: `DISC-05` applies `1.35x` pedestrian detour to walking distance/time; `ROUT-02` triggers `Smart Hybrid` when a stop is `>1 km` away.
   - What's unclear: Whether `>1 km` triggers on `rawHaversineKm > 1.0` or `walkKm (raw * 1.35) > 1.0`.
   - Recommendation: Trigger `Smart Hybrid` on `rawHaversineKm > 1.0` (so a stop 800 m straight-line / ~1.08 km walk remains walkable public-transit-first, while true >1 km arterial gaps trigger the first/last-mile connector), and document this explicitly in `router.ts` + unit tests.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Next.js 16.5.0 & Vitest 5.1.2 (`>=24.15`) | ✓ | `v24.22.1` | — |
| npm | Package installation | ✓ | `11.17.0` | — |
| Git | Repository & GSD commits | ✓ | `2.55.0.windows.5` | — |
| `leaflet`, `react-leaflet`, `lucide-react`, `vitest` | Phase 1 map, icons & unit tests | ✗ (not yet in `package.json`) | Target: `1.9.4`, `5.0.0`, `1.88.0`, `5.1.2` | Install in Wave 1 after `checkpoint:human-verify` |

**Missing dependencies with no fallback:**
- `leaflet`, `react-leaflet`, `lucide-react`, `@types/leaflet`, `clsx`, `tailwind-merge`, `vitest` must be installed into `package.json` in Phase 1 Wave 1.

## Security Domain

`security_enforcement` is `true` (`security_asvs_level: 1`) in `.planning/config.json:51-52`.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| **V2 Authentication** | no | Zero-login commuter architecture (`Out of Scope`) — no auth surface in Phase 1. |
| **V3 Session Management** | no | No sessions or cookies in Phase 1. |
| **V4 Access Control** | no | Public static corridor seed in Phase 1 (RLS read-only policies deferred to Phase 2). |
| **V5 Input Validation** | yes | Bound/sanitize autocomplete search strings, guard NaN/out-of-range GPS coordinates (`lat`/`lng` finite bounds & `>5 km` corridor check), and render all stop/landmark strings via React JSX (`react-leaflet` `<Popup>` / `<Tooltip>`), never raw HTML string interpolation or `dangerouslySetInnerHTML`. |
| **V6 Cryptography** | no | No secrets, encryption, or tokens in Phase 1. |

### Known Threat Patterns for Next.js + Leaflet Client App

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| DOM XSS in Leaflet `L.divIcon` / `bindPopup` | Tampering | Keep `L.divIcon` HTML strictly static icon/badge markup (zero dynamic stop/landmark string concatenation into `html:`), and render all dynamic stop names/landmarks inside React `<Popup>` / `<Tooltip>` JSX. |
| Geolocation spoofed / invalid `NaN` / out-of-bounds coordinates | Tampering / DoS | Validate `Number.isFinite(lat) && Number.isFinite(lng)` and enforce `>5 km` corridor boundary notice before running Haversine loops. |
| OpenStreetMap tile `403` / referrer leakage | Information Disclosure / Availability | Load tiles strictly over `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with proper OSM attribution; do not strip `Referer` (`Referrer-Policy: strict-origin-when-cross-origin` hardened in Phase 3). |

## Sources

### Primary (HIGH confidence — verified in-session)
- Workspace files: `D:/Community_project/package.json` (`next@16.5.0`, `react@19.3.1`, `tailwindcss@4.3.3`, `@tailwindcss/turbopack@4.3.3`), `next.config.ts` (`cacheComponents: true`, `partialPrefetching: true`, `turbopack.rules["*.css"]`), `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `tsconfig.json`, `eslint.config.mjs`, `.planning/config.json`.
- Local Next.js 16.5.0 docs: `node_modules/next/dist/docs/app/guides/lazy-loading.md` (`ssr: false` disallowed in Server Components), `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` (`<Activity>` route preservation), `node_modules/next/dist/docs/app/guides/testing/vitest.md` (Vitest 5 + Node >=24.15 + `@types/node@24`).
- Live npm registry & `gsd-tools`: `npm view` versions + `postinstall` checks and `gsd-tools query package-legitimacy check` for `leaflet@1.9.4`, `react-leaflet@5.0.0`, `lucide-react@1.88.0`, `clsx@2.1.1`, `tailwind-merge@3.7.3`, `@types/leaflet@1.9.23`, `vitest@5.1.2`.

### Secondary (MEDIUM confidence — cross-checked web sources)
- Bengaluru stop coordinates: `mapcarta.com` (SVIT, Kogilu Cross, Jakkur, Mekhri Circle, Yelahanka Old Town, GKVK, Tin Factory, Shivajinagar, Cantonment, Mantri Square, Sandal Soap Factory), `geoview.info` (Yelahanka New Town, Kempegowda Bus Station, BEL Circle), `wikipedia.org` (Goraguntepalya, Majestic Metro, Cubbon Park, MG Road, Indiranagar, KR Puram, Vidhana Soudha), `mindat.org` (Rajanukunte), `housing.com` (Manyata Tech Park, Kalyan Nagar), `latitude.to` (IISc), `findlatitudeandlongitude.com` (Esteem Mall Hebbal, Nagawara).
- BMTC routes & fares: `bangalorecitybus.in`, `iloveblr.com`, `moovitapp.com`, `bmtcbus.com`, `narasimhadatta.info` (`285-M`, `284`, `KIA-9`, `401-K`, `276`, `500-D`, `V-500D`, `290-E`, `315`), `vijaykarnataka.com` & `southmatters.com` (BMTC Ordinary `₹10–₹44`, Vajra AC `₹20–₹90`), `airportbus.in` (`KIA-9` `₹290` full fare).
- Namma Metro routes, headways & fares: `bengalurumetro.in` (`₹10–₹90` distance slabs, 5–10% NCMC/Smart Card discount, zero interchange fee), `metrofare.in` & `bangaloremetrotimings.com` (3–5 min peak, 10–15 min off-peak, Green/Purple segment times).
- Bengaluru RTA auto & aggregator baselines: `newindianexpress.com` & `cardekho.com` (RTA auto `₹36` for first 2 km + `₹18/km`, 1.5x night surcharge), `grabon.in` & `karcompare.in` (Rapido/Uber Go Bengaluru baselines).
- Tailwind CSS v4 `@layer` + Leaflet CSS cascade pattern: cross-checked Tailwind v4 CSS layer ordering with Next.js/Turbopack.

### Tertiary (LOW confidence)
- Micro-facility flags on secondary roadside stops and per-stop cumulative `mins_from_start` offsets (`## Assumptions Log` A1–A4).

## Metadata

**Confidence breakdown:**
- Standard stack & Next.js 16 / Tailwind v4 / Leaflet setup: **HIGH** — verified directly in installed workspace files, bundled Next.js docs, and npm registry.
- Curated 25-stop & 12-route Bengaluru corridor data: **MEDIUM** — coordinates, route alignments, and official fare tariffs verified across multiple mapping/transit sources; micro-stop facility flags and minute-by-minute stop offsets use deterministic corridor averages.
- Architecture & Pitfalls: **HIGH** — grounded in `next.config.ts` (`cacheComponents`, `turbopack`), `globals.css`, and pure TypeScript modular separation.

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (30 days for stable stack; verify Bengaluru transit fares if BMTC/BMRCL announces new revisions).
