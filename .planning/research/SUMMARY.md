# Project Research Summary

**Project:** Local Public Transportation Information & Route Assistance System (1BCP308)
**Domain:** Commuter-First Multimodal Public Transit Information & Route Assistance Web App (North-to-Central Bengaluru Corridor)
**Researched:** 2026-12-06
**Confidence:** HIGH

## Executive Summary

This product is a commuter-first, zero-login multimodal transit route-assistance web application focused on a curated North-to-Central Bengaluru corridor (20–25 stops, 10–12 BMTC Bus & Namma Metro routes). Unlike commercial ride-hailing aggregators or city-wide GTFS dumps that overwhelm newcomers with cryptic stop codes, ad clutter, and cab upsells, experts build high-trust corridor assistants using a **Server-Loaded Network + Client-Side Deterministic Routing** architecture: load the compact (<30 KB) normalized relational dataset (`stops`, `routes`, `route_stops`) once on the server, then execute Haversine proximity math, tiered graph routing, and plain-English Co-Pilot step generation instantaneously in browser memory (<2 ms) with zero network waterfalls.

The recommended approach follows the three-phase delivery model in `BRIEF.md` and `PROJECT.md` while keeping data contracts identical from day one. In **Phase 1 (Walking Prototype)**, build bottom-up from canonical relational TypeScript types (`src/types/transit.ts`) and a 1:1 local seed (`src/data/transitData.ts`) into a pure, framework-agnostic routing engine (`Direct` → `1-Transfer` → `Smart Hybrid` → `Secondary Fair-Fare Fallback`), paired with a strict **Minimalist Light Glassmorphism** 5-step UI and a persistently mounted `react-leaflet@5.0.0` + `leaflet@1.9.4` OpenStreetMap split-screen view. **Phase 2 (Supabase Backend)** swaps only the server-side repository adapter to read PostgreSQL (`stops`, `routes`, `route_stops`) via a cookie-less `@supabase/supabase-js` anon client with read-only RLS policies. **Phase 3 (Polish & Deploy)** adds scoped external deep links (Google Maps walking / Uber fallback), mobile viewport/GPS QA, and Vercel production hardening.

The primary technical risks arise from combining **Next.js 16.5.0 (`cacheComponents: true`, Turbopack)**, **React 19.3.1**, **Tailwind CSS v4.3.3**, and **Leaflet**, alongside **Bengaluru corridor routing edge cases**. Specifically: `next/dynamic(..., { ssr: false })` fails if placed in Server Components; `react-leaflet@4.x` or `leaflet@2.0.0-beta.6` breaks React 19 / `v5` compatibility; Turbopack breaks Leaflet's default PNG markers; Tailwind v4 Preflight warps map tiles while the starter `globals.css` leaks dark-mode rules; `@supabase/ssr` cookie reads crash static prerendering under `cacheComponents: true`; and naive undirected Haversine routing misroutes reverse trips (`Majestic → Yelahanka`), ignores flyover walking detours, or lets ride-hailing outrank BMTC/Metro. Every one of these risks is mitigated cleanly through strict client/server boundaries, `L.divIcon` markers, CSS `@layer` ordering, cookie-less cached Supabase reads with `anon` `SELECT` RLS, a `1.35x` pedestrian detour multiplier, explicit directional `route_stops` + hub interchange walk edges, and tier-enforced routing tests.

---

## Key Findings

### Recommended Stack

The workspace already pins `next@16.5.0` (`cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS binding), `react@19.3.1`, `TypeScript ^5`, and `tailwindcss@4.3.3` + `@tailwindcss/turbopack`. Adding Leaflet v1.9.4 + React-Leaflet v5.0.0 gives zero-API-key OpenStreetMap mapping with native React 19 peer compatibility, while Tailwind v4 utilities + `lucide-react` deliver light glassmorphism without a heavy component library. See [STACK.md](file:///D:/Community_project/.planning/research/STACK.md).

**Core technologies:**
- **Next.js `16.5.0` (App Router + Turbopack):** Full-stack React framework — already scaffolded with `src/` layout and `optimizePackageImports` for `lucide-react`; supports clean Phase 1 local → Phase 2 Supabase Server Component transition.
- **React `19.3.1` + TypeScript `^5`:** UI & type-safety foundation — strict TypeScript contracts keep Phase 1 `src/data/transitData.ts` 1:1 with Phase 2 PostgreSQL tables.
- **Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`) + `clsx` `^2.1.1` + `tailwind-merge` `^3.7.3`:** Styling system — delivers crisp light glassmorphism (`bg-white/80 backdrop-blur-md`) with zero UI framework overhead once starter dark-mode rules are removed.
- **Leaflet `^1.9.4` + React-Leaflet `^5.0.0` (`@types/leaflet@^1.9.23`):** Interactive OpenStreetMap engine — `react-leaflet@5.0.0` explicitly supports `react@^19.0.0` and `leaflet@^1.9.0` (do **not** upgrade to `leaflet@2.0.0-beta.6` or downgrade to `react-leaflet@4.x`).
- **Lucide React `^1.88.0`:** Iconography — React 19 compatible, auto-optimized by Next.js 16 for bus, metro, walk, connector, GPS, and stop-facility badges.
- **Supabase (`@supabase/supabase-js@^2.120.0`, `zod@^4.6.7`):** Phase 2 database client & runtime validation — stateless anon client works inside Next.js 16 `'use cache'` / ISR boundaries (`@supabase/ssr@^0.12.7` reserved only for dynamic cookie-bound routes inside `<Suspense>`).
- **Vitest `^5.1.2` & Playwright `^1.65.2` (dev):** Verification — Vitest for deterministic routing/Haversine/guardrail unit tests in Phase 1; Playwright for Phase 3 mobile (`375px`) and desktop split-screen map QA.

### Expected Features

Every feature maps directly to the **5-step commuter flow** and enforces the **Public Transport First** guardrail: BMTC Bus and Namma Metro are always the primary hero options, while Rapido, Namma Yatri/Meter Auto, and Uber appear strictly for >1 km / anti-2-transfer connectors or collapsed secondary fallbacks. See [FEATURES.md](file:///D:/Community_project/.planning/research/FEATURES.md).

**Must have (table stakes — Phase 1 MVP):**
- **Step 1 (Enter Journey):** Origin/destination autocomplete with landmark aliases + one-tap Swap, browser GPS "Use My Location" with graceful manual fallback, and 3-way route priority filter (`Cheapest`, `Balanced`, `Fewest Transfers`).
- **Step 2 (Discover Nearby Stops):** Top nearby stops ranked by Haversine distance with realistic walk time and grouped BMTC/Metro route badges.
- **Step 3 (View Routes & Connections):** Direct Bus/Metro and 1-Transfer Bus↔Bus / Bus↔Metro routing across hubs (Hebbal, Yeshwantpur, Majestic).
- **Step 4 (Compare Travel Estimates):** Transparent total ₹ fare, duration (min), and transfer count badges per option.
- **Step 5 (Plan Trip / Co-Pilot Guide):** Interactive Leaflet map (`ssr: false`) in desktop split-screen / mobile stacked view paired with a step-by-step boarding/alighting checklist.

**Should have (competitive differentiators):**
- **Newcomer Corridor Quick-Pick Presets:** One-tap popular routes (*SVIT Gate → Majestic*, *Yelahanka → Manyata*, *Hebbal → MG Road*) for zero-typing onboarding.
- **Stop Facility & Safety Badges:** Shelter, seating, street lighting, metro interchange, and wheelchair icons per stop.
- **Tiered Route Guardrail & >1 km Prompt:** Strict `Direct` → `1-Transfer` → `Smart Hybrid` (>1 km or replacing 2+ transfers) → collapsed `Secondary Fair-Fare Fallback` hierarchy.
- **Plain-English Landmarks, Interchange Coaching & Savings Badge:** Visual cues (*"Opposite Esteem Mall skywalk"*), hub transfer instructions, visual mode chain (`Walk → BMTC 285 → Metro`), and *"Saves ₹X vs cab"* / RTA meter baseline (`₹36/2 km + ₹18/km`).
- **"Missed Bus / Stuck?" One-Tap Reroute Helper:** Recalculates the next best transit route or fair fallback directly from the current/missed stop.
- **Scoped External Deep Links (Phase 3):** One-tap Google Maps walking / Uber fallback links pre-filled with exact `lat,lng` coordinates only on eligible legs.

**Defer (v2+ / explicitly out of scope):**
- Additional Bengaluru corridors (Whitefield, Electronic City), automated BMTC GTFS importers, community facility reporting.
- **Anti-features never to build:** Ride-hailing-first hero cards, live bus GPS polling, login/UPI/KYC paywalls, uncurated 3,000-stop dumps, dark mode, or AR camera wayfinding.

### Architecture Approach

The system uses a **Server-Loaded Network + Client-Side Deterministic Routing** architecture. `src/app/page.tsx` (Server Component) fetches the normalized `TransitNetwork` (`stops`, `routes`, `routeStops`) through `TransitRepository` (Phase 1 local seed vs. Phase 2 Supabase PostgreSQL) and passes it to a single `'use client'` `CommuterShell`. Inside `CommuterShell`, `buildTransitGraph` indexes the network in memory so pure TypeScript modules under `src/lib/transit/` (`haversine.ts`, `graph.ts`, `router.ts`, `copilot.ts`) evaluate all 5 steps deterministically without DOM, React, or DB coupling. See [ARCHITECTURE.md](file:///D:/Community_project/.planning/research/ARCHITECTURE.md).

**Major components:**
1. **`TransitRepository` (`src/lib/repositories/`)** — Async data boundary abstracting `localTransitRepo` (Phase 1 `src/data/transitData.ts`) and `supabaseTransitRepo` (Phase 2 `@supabase/supabase-js` with automatic local fallback).
2. **Pure Domain Engine (`src/lib/transit/`)** — Framework-agnostic Haversine proximity, adjacency indexing, 4-tier Public-Transport-First router, Co-Pilot step/reroute generator, and Phase 3 deep-link builders.
3. **`CommuterShell` & `Step*` Planner Panels (`src/components/planner/`)** — Holds ephemeral trip state (`origin`, `destination`, `filter`, `selectedOptionId`, `activeStepIndex`, mobile view toggle) and renders the light glassmorphism 5-step flow.
4. **`MapPane` & `TransitMap` (`src/components/map/`)** — Isolates `next/dynamic(..., { ssr: false })` inside a `'use client'` wrapper, keeps `<MapContainer>` persistently mounted across all 5 steps, renders custom `L.divIcon` markers, and syncs viewport/resizes via `useMap()`.

### Critical Pitfalls

Top risks identified in [PITFALLS.md](file:///D:/Community_project/.planning/research/PITFALLS.md) and their concrete preventions:

1. **Next.js 16 `ssr: false` Error, React 19 StrictMode Double-Init & Broken Turbopack Icons** — Never put `dynamic(..., { ssr: false })` in `page.tsx`; hoist it to module scope inside `'use client'` `MapPane.tsx`, pin `react-leaflet@^5.0.0` + `leaflet@^1.9.4`, keep `<MapContainer>` persistently mounted across steps, and use `L.divIcon` / `<CircleMarker>` instead of Leaflet's default PNG icons.
2. **Tailwind v4 CSS Cascade Clash, Dark-Mode Starter Leakage & Glass `z-index` Collisions** — Declare `@layer theme, base, leaflet, components, utilities;` in `globals.css`, import `leaflet.css` into `layer(leaflet)`, override `.leaflet-container img { max-width: none !important; }`, strip `@media (prefers-color-scheme: dark)` from `globals.css` (`color-scheme: light`), and isolate map panes (`z-0 isolation-auto`) below `z-[1000]` floating glass overlays.
3. **Next.js 16 `cacheComponents: true` vs. `@supabase/ssr` & Silent Empty RLS Reads** — Do **not** use `cookies()`-bound `createServerClient` for public transit reads (causes build failure outside `<Suspense>` or inside `'use cache'`); use a cookie-less anon `@supabase/supabase-js` client with explicit `FOR SELECT TO anon, authenticated USING (true)` RLS policies on all 3 tables.
4. **Bengaluru Routing Bugs (Flyover Detours, Unidirectional Sequences, Teleport Transfers, Guardrail Inversion)** — Apply a `1.35x` pedestrian detour factor to Haversine walks, enforce directional `route_stops` traversal (forward/reverse stop slicing so Co-Pilot never lists stops backward), model explicit walk-transfer edges at hubs (Majestic Bus ↔ Metro ~450 m / 6 min), and enforce explicit tier priority before sorting by `Cheapest` / `Balanced` / `Fewest Transfers`.
5. **Mobile Geolocation Hangs, Out-of-Corridor Snapping & Hidden-Container Gray Map Tiles** — Use two-step geolocation (6s high-accuracy → 8s low-accuracy retry + manual fallback), add a `>5 km` corridor geofence notice, and attach a `ResizeObserver` (`useMap().invalidateSize()` + `fitBounds()`) for mobile tab/sheet toggles.

---

## Implications for Roadmap

Research strongly validates a **3-phase roadmap** matching `BRIEF.md` and `PROJECT.md`, with Phase 1 cleanly sequenced bottom-up (Data & Pure Routing Engine → Map & 5-Step Light Glassmorphism UI) so core transit guardrails and Next.js 16 / React 19 / Leaflet integration risks are retired before touching Supabase or deployment polish.

### Phase 1: Walking Prototype (Corridor Data, Routing Engine, Map & 5-Step Light Glassmorphism UI)
**Rationale:** All 5 commuter steps depend on the relational data model (`stops`, `routes`, `route_stops`) and pure routing engine; simultaneously, all high-severity framework risks (Next.js 16 `ssr: false` boundary, React 19 StrictMode `<MapContainer>` lifecycle, Tailwind v4 CSS layering, light theme enforcement) surface when wiring the map and planner shell. Solving both locally with zero external DB friction proves the complete product end-to-end.
**Delivers:**
- Canonical TypeScript schema (`src/types/transit.ts`) + curated 20–25 stop, 10–12 route Bengaluru corridor seed (`src/data/transitData.ts`) + `localTransitRepo`.
- Pure TypeScript engine (`haversine.ts`, `graph.ts`, `router.ts`, `copilot.ts`) with Vitest unit tests covering bidirectional North↔Central pairs, `1.35x` walk detours, hub walk transfers, `>1 km` `Smart Hybrid` triggers, and `"Missed Bus / Stuck?"` rerouting.
- Minimalist light glassmorphism UI (`globals.css` dark-mode stripped + `@layer` Leaflet fix), `'use client'` `MapPane` (`next/dynamic` `ssr: false`), custom `L.divIcon` markers, `ResizeObserver` viewport sync, and full 5-step desktop split-screen / mobile-responsive `CommuterShell`.
**Addresses:** All P1 Table Stakes + core Differentiators (Quick-Pick presets, facility badges, plain-English landmarks/interchange coaching, savings/RTA meter comparison, `"Missed Bus / Stuck?"` rerouter).
**Avoids:** Pitfalls 1, 2, 3, 5, and the map-resize / GPS-fallback parts of Pitfall 6.

### Phase 2: Supabase Backend & Live Data Boundary
**Rationale:** Because Phase 1 models `stops`, `routes`, and `route_stops` 1:1 behind `TransitRepository`, Phase 2 becomes a low-risk server adapter swap once Phase 1 routing and UX are validated. Separating DB provisioning and Next.js 16 `cacheComponents` caching prevents backend setup from blocking UI/routing iteration.
**Delivers:**
- `supabase/schema.sql` (strict DDL + constraints + `anon` read-only RLS policies) and idempotent `supabase/seed.sql` matching `src/data/transitData.ts` 1:1.
- Cookie-less `@supabase/supabase-js` server repository (`supabaseTransitRepo.ts`) using parallel fetches / `'use cache'` + `revalidate` compatibility, `zod` response/env validation, and resilient fallback to `localTransitRepo`.
- Verified `next build` under `cacheComponents: true` and unauthenticated `anon` read verification.
**Uses:** `@supabase/supabase-js@^2.120.0`, `zod@^4.6.7`, `supabase` CLI (`gen types typescript`).
**Implements:** Relational-Mirror Repository Pattern + Security & Caching Boundary.
**Avoids:** Pitfall 4 (`cacheComponents: true` + `cookies()` build failures and silent empty RLS reads).

### Phase 3: Polish, Scoped Deep Links & Vercel Production Deployment
**Rationale:** External handoff links (Google Maps / Uber) and real-device HTTPS testing (geolocation permissions, OSM `Referrer-Policy`, mobile `375px` glassmorphism performance) are best executed after live data and core flows are stable.
**Delivers:**
- Pure deep-link builders (`src/lib/transit/deeplinks.ts`) + `DeepLinkActions` scoped strictly to final walk, `Smart Hybrid` >1 km connector, or collapsed `Secondary Fair-Fare Fallback` legs with exact `lat,lng` coords and `rel="noopener noreferrer"`.
- Geolocation outside-corridor (`>5 km`) notice, empty/error state polish, and Playwright E2E checks across `375×812` mobile and `1280×800` desktop viewports.
- Production Vercel configuration (`Referrer-Policy: strict-origin-when-cross-origin` for OSM tiles, env validation, verified HTTPS preview deployment).
**Addresses:** Phase 3 MVP polish items and physical mobile QA.
**Avoids:** OSM `403` tile blocks in production, ambiguous name-based deep-link failures, and Android scroll jank from excessive `backdrop-blur`.

### Phase Ordering Rationale

- **Bottom-up dependency chain:** `types/transit.ts` + `transitData.ts` → `lib/transit/` pure engine → `MapPane` + `CommuterShell` → `supabaseTransitRepo` → `deeplinks` + Vercel QA ensures zero circular dependencies and no throwaway Phase 1 code.
- **Early risk retirement:** Putting Leaflet + Next.js 16 + Tailwind v4 CSS layering and bidirectional routing unit tests in Phase 1 retires 5 of the 6 critical pitfalls immediately.
- **Repository isolation:** Keeping `TransitRepository` async from Phase 1 allows Phase 2 PostgreSQL integration without touching a single line of routing or React UI code.

### Research Flags

Phases needing targeted verification during planning:
- **Phase 1 (Corridor Data Authoring):** Verify exact stop coordinates, bidirectional BMTC bus route stop sequences (e.g., 285/401/KIA-9/500D via Yelahanka, Hebbal, Mekhri Circle, Majestic, Manyata, Indiranagar), and current BMTC/Namma Metro/RTA fare slabs before locking `transitData.ts`.
- **Phase 2 (`cacheComponents: true` + Supabase):** Verify `'use cache'` / `cacheLife` / `revalidate` behavior against `next@16.5.0` local docs when wiring `supabaseTransitRepo.ts` so `next build` passes cleanly with zero `<Suspense>` boundary errors.

Phases with well-documented standard patterns (skip deep research-phase):
- **Phase 1 (Core UI, Map & Engine Architecture):** Leaflet `dynamic({ ssr: false })`, `react-leaflet@5`, Tailwind v4 `@layer`, and Haversine/graph routing patterns are fully verified against installed local docs and npm metadata.
- **Phase 3 (Deep Links & Vercel QA):** Universal HTTPS deep links, `ResizeObserver`, and Playwright viewport checks follow standard web patterns.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | **HIGH** | Versions, peer dependencies (`react-leaflet@5.0.0` + `react@19.3.1`), `next.config.ts` (`cacheComponents`, `turbopack`), and `node_modules/next/dist/docs/` verified directly in workspace and npm registry. |
| Features | **MEDIUM** | Grounded in `BRIEF.md` / `PROJECT.md` and Bengaluru transit benchmarks (BMTC, Namma Metro, RTA auto rates); exact stop-by-stop corridor timetables/coordinates require verification during Phase 1 data seeding. |
| Architecture | **HIGH** | Verified against Next.js `16.5.0` local docs, `tsconfig.json`, and established React 19 / Leaflet / Supabase RLS separation patterns. |
| Pitfalls | **HIGH** | Verified directly against installed `globals.css`, `next.config.ts`, Next.js 16 bundled docs, Tailwind v4 Preflight rules, and OSM/Supabase policies. |

**Overall confidence:** **HIGH**

### Gaps to Address

- **Corridor Stop & Route Fact-Checking:** Exact lat/lng coordinates, landmark phrasing, facility flags, and bidirectional stop sequences for the 20–25 North-to-Central Bengaluru stops must be cross-checked and covered by Vitest assertions during Phase 1 planning/seeding.
- **Turbopack + `leaflet.css` Build Smoke Test:** Verify early in Phase 1 that `npm run build` accepts `@import "leaflet/dist/leaflet.css" layer(leaflet);` under `@tailwindcss/turbopack@4.3.3` without asset `url(...)` loader errors.
- **Supabase Live Caching Verification:** Confirm whether Next.js `16.5.0` with `cacheComponents: true` prefers `'use cache'` + `cacheLife` inside `supabaseTransitRepo.ts` over segment `revalidate`, and test unauthenticated `anon` queries against live Supabase RLS.
- **Real-Device HTTPS Mobile Testing:** Browser devtools cannot replicate iOS Safari indoor GPS timeouts or production OSM `Referer` headers; validate both on a live Vercel preview URL in Phase 3.

---

## Sources

### Primary (HIGH confidence)
- Local Workspace & Next.js `16.5.0` Bundled Docs — `package.json`, `next.config.ts`, `tsconfig.json`, `src/app/globals.css`, `node_modules/next/dist/docs/app/guides/lazy-loading.md`, `cacheComponents.md`, `turbopack.md`, `upgrading/version-16.md`
- Project Specifications — `D:/Community_project/BRIEF.md`, `D:/Community_project/.planning/PROJECT.md`
- Live npm Registry Metadata — `react-leaflet@5.0.0`, `leaflet@1.9.4`, `@types/leaflet@1.9.23`, `lucide-react@1.88.0`, `@supabase/supabase-js@2.120.0`, `@supabase/ssr@0.12.7`, `clsx@2.1.1`, `tailwind-merge@3.7.3`, `zod@4.6.7`, `vitest@5.1.2`, `@playwright/test@1.65.2`

### Secondary (MEDIUM confidence)
- Cross-Checked Web & Ecosystem Documentation — `react-leaflet` v5 React 19 / StrictMode behavior, Tailwind CSS v4 `@layer` + Leaflet tile Preflight fix, OpenStreetMap Tile Usage Policy (`Referrer-Policy`), Supabase RLS public-read patterns
- Bengaluru Transit Domain Benchmarks — BMTC Ordinary/Vajra fare revisions, Namma Metro distance slabs, Bengaluru RTA auto meter tariffs (`₹36` first 2 km + `₹18/km`), Tummoc / Namma BMTC / Citymapper UX comparisons

---
*Research completed: 2026-12-06*
*Ready for roadmap: yes*
