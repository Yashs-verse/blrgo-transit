# Architecture Research

**Domain:** Local Public Transportation Information & Route Assistance System (Next.js App Router + Leaflet + Relational Transit Data + Supabase)
**Researched:** 2026-12-06
**Confidence:** HIGH (verified against installed Next.js `16.5.0` local docs, `tsconfig.json`, `BRIEF.md`, and React 19 / Leaflet / Supabase SSR patterns)

## Standard Architecture

### System Overview

The system follows a **Server-Loaded Network + Client-Side Deterministic Routing** architecture. Because the curated North-to-Central Bengaluru transit network is compact (~25 stops, ~12 routes, ~150 `route_stops`, under 30 KB of JSON), the Next.js Server Component loads the normalized relational dataset from the active repository (Phase 1: local TypeScript seed; Phase 2: Supabase PostgreSQL) and hydrates a single client-side `CommuterShell`. All Haversine proximity calculations, multi-modal graph routing, Co-Pilot step generation, and Leaflet map interactions then execute instantaneously in memory with zero network waterfall and full offline resilience during Phase 1.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         Next.js App Router (Server)                          │
│  ┌──────────────────────┐       ┌──────────────────────────────────────────┐ │
│  │ src/app/page.tsx     │──────▶│ TransitRepository (src/lib/repositories) │ │
│  │ (Server Component)   │       │  ├── Phase 1: localTransitRepository     │ │
│  └──────────┬───────────┘       │  │     (src/data/transitData.ts)         │ │
│             │                   │  └── Phase 2: supabaseTransitRepository  │ │
│             │ Serialized        │        (@supabase/supabase-js + RLS)     │ │
│             │ TransitNetwork    └──────────────────────────────────────────┘ │
├─────────────┼────────────────────────────────────────────────────────────────┤
│             ▼           Client Shell ("use client")                          │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │ CommuterShell (5-Step State + Desktop Split-Screen / Mobile Layout)    │  │
│  │                                                                        │  │
│  │  ┌──────────────────────────────┐   ┌───────────────────────────────┐  │  │
│  │  │ Left Pane: 5-Step Flow UI    │   │ Right Pane: MapPane           │  │  │
│  │  │  • JourneyInput (Step 1)     │   │  (next/dynamic ssr: false)    │  │  │
│  │  │  • NearbyStopsList (Step 2)  │◀─▶│   └─▶ TransitMap (Leaflet)    │  │  │
│  │  │  • RouteOptionsList (Step 3) │   │        • OSM TileLayer        │  │  │
│  │  │  • FareCompareStrip (Step 4) │   │        • Stop Markers         │  │  │
│  │  │  • CoPilotGuide (Step 5)     │   │        • Mode Polylines       │  │  │
│  │  └──────────────┬───────────────┘   └───────────────────────────────┘  │  │
│  │                 │                                                      │  │
│  │                 ▼                                                      │  │
│  │  ┌──────────────────────────────────────────────────────────────────┐  │  │
│  │  │ Pure Domain Engine (src/lib/transit/) — Zero React / DOM / DB    │  │  │
│  │  │  haversine.ts  │  graph.ts  │  router.ts  │  copilot.ts          │  │  │
│  │  └──────────────────────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| `src/app/page.tsx` | Server entry point; fetches `TransitNetwork` from active repository and renders `<CommuterShell>` | Next.js 16 async Server Component (`export const revalidate = 300` in Phase 2) |
| `TransitRepository` | Abstracts data source behind a single async contract (`getTransitNetwork()`) | Interface + factory returning Phase 1 static adapter or Phase 2 Supabase adapter |
| `src/data/transitData.ts` | Curated relational dataset (`stops`, `routes`, `routeStops`) mirroring PostgreSQL schema 1:1 | Typed `const` arrays in `src/data/transitData.ts` |
| `src/lib/transit/*` | Pure domain logic: Haversine proximity, transit graph indexing, multi-modal routing, Co-Pilot step builder | Framework-agnostic TypeScript modules (no `react`, `window`, or `@supabase/*` imports) |
| `CommuterShell` | Owns active commuter session state (origin, destination, GPS fix, filter, selected route, Co-Pilot checklist, reroute state) | `'use client'` root coordinator using `useMemo` over `TransitGraph` |
| `Step*` UI Components | Render the 5-step flow inside light glassmorphism cards (`JourneyInput`, `NearbyStops`, `RouteResults`, `EstimateCompare`, `CoPilotGuide`) | Pure presentational `'use client'` components receiving derived props + callbacks |
| `MapPane` | Dynamic-import boundary enforcing `{ ssr: false }` inside a client module | `'use client'` wrapper calling `next/dynamic(() => import('./TransitMap'), { ssr: false })` |
| `TransitMap` | Interactive OpenStreetMap + Leaflet visualization of stops, user GPS, mode-colored polylines, and active step highlight | `'use client'` `react-leaflet` + custom `L.divIcon` markers + `useMap()` viewport controller |

---

## Recommended Project Structure

```
src/
├── app/
│   ├── layout.tsx                  # Root layout, light-mode viewport, Geist fonts
│   ├── page.tsx                    # Server Component: loads TransitNetwork via repository
│   └── globals.css                 # Tailwind v4 tokens + light glassmorphism utilities
├── types/
│   └── transit.ts                  # Canonical DB-mirrored & computed domain interfaces
├── data/
│   └── transitData.ts              # Phase 1 curated seed (stops, routes, routeStops)
├── lib/
│   ├── repositories/
│   │   ├── transitRepository.ts    # Interface + source selector (local vs Supabase)
│   │   ├── localTransitRepo.ts     # Phase 1 adapter reading src/data/transitData.ts
│   │   └── supabaseTransitRepo.ts  # Phase 2 adapter querying PostgreSQL via Supabase
│   ├── supabase/
│   │   └── server.ts               # Read-only anon Supabase client (Phase 2)
│   └── transit/
│       ├── haversine.ts            # Distance (km/m), walk ETA, nearby stop ranking
│       ├── graph.ts                # Builds indexed adjacency maps from relational tables
│       ├── router.ts               # Direct, 1-Transfer, Smart Hybrid & Fallback planner
│       ├── copilot.ts              # Plain-English Co-Pilot step generator + rerouter
│       └── deeplinks.ts            # Phase 3 Google Maps & Uber/Rapido deep-link builders
└── components/
    ├── CommuterShell.tsx           # Split-screen layout + 5-step state coordinator
    ├── map/
    │   ├── MapPane.tsx             # 'use client' dynamic({ ssr: false }) boundary
    │   ├── TransitMap.tsx          # Leaflet MapContainer, polylines, markers, popup
    │   ├── MapViewportSync.tsx     # useMap() helper to fitBounds / flyTo active step
    │   └── MapSkeleton.tsx         # Light glassmorphism loading placeholder
    └── planner/
        ├── StepStepper.tsx         # 5-step progress indicator & step navigation
        ├── JourneyInputPanel.tsx   # Step 1: Origin/Dest, GPS button, priority filter
        ├── NearbyStopsPanel.tsx    # Step 2: Haversine distance, walk min, facility badges
        ├── RouteResultsPanel.tsx   # Step 3 & 4: Hero transit cards + mode chain + ₹ compare
        ├── CoPilotGuidePanel.tsx   # Step 5: Interactive checklist + "Missed Bus / Stuck?"
        └── DeepLinkActions.tsx     # Phase 3: External handoff buttons (Maps / Uber)
supabase/                           # Phase 2 database artifacts (outside src/)
├── schema.sql                      # DDL for stops, routes, route_stops + RLS policies
└── seed.sql                        # Idempotent INSERTs matching src/data/transitData.ts
```

### Structure Rationale

- **`src/types/transit.ts` as the single schema contract:** Keeping `StopRecord`, `RouteRecord`, and `RouteStopRecord` separate from UI/routing types guarantees that Phase 1 `transitData.ts` and Phase 2 Supabase rows conform to the exact same shape.
- **`src/lib/transit/` completely decoupled from Next.js and React:** Putting Haversine, graph indexing, routing, and Co-Pilot generation in pure TypeScript modules means routing logic can be unit-tested directly with Node/Vitest without mocking DOM, Leaflet, or Supabase.
- **`src/lib/repositories/` behind a single async boundary:** Only `src/app/page.tsx` (or a future `/api/transit` Route Handler) talks to `transitRepository`. UI and routing components never import `src/data/transitData.ts` or `@supabase/supabase-js` directly.
- **`src/components/map/MapPane.tsx` isolated from `TransitMap.tsx`:** Next.js `16.5.0` explicitly forbids `next/dynamic(..., { ssr: false })` inside Server Components (`node_modules/next/dist/docs/app/guides/lazy-loading.md`). Wrapping `TransitMap` inside a `'use client'` `MapPane.tsx` satisfies Next.js 16's Client Component boundary cleanly and keeps Leaflet's `window`/`document` side effects out of SSR.

---

## Architectural Patterns

### Pattern 1: Relational-Mirror Repository (Phase 1 Local → Phase 2 Supabase)

**What:** Model Phase 1 in-memory data with the exact 3 relational tables (`stops`, `routes`, `route_stops`) and expose them through an async `TransitRepository` interface. Phase 2 swaps the implementation without touching `CommuterShell`, `router.ts`, or `TransitMap.tsx`.

**When to use:** Always when prototyping offline-first with a planned PostgreSQL migration.

**Trade-offs:** Requires an explicit `snake_case` → `camelCase` mapper (or uniform `snake_case` field names on raw record types) in `supabaseTransitRepo.ts`, but eliminates schema drift and migration rewrites.

**Example:**
```typescript
// src/types/transit.ts
export type TransitMode = 'bus' | 'metro';

export interface Stop {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  landmark: string;
  isInterchange: boolean;
  hasShelter: boolean;
  hasSeating: boolean;
  hasLighting: boolean;
  isWheelchairAccessible: boolean;
}

export interface Route {
  id: string;
  code: string;          // e.g. "285-M", "GREEN-LINE"
  name: string;
  mode: TransitMode;
  baseFareInr: number;
  farePerStopInr: number;
  headwayMins: number;
  colorHex: string;
}

export interface RouteStop {
  routeId: string;
  stopId: string;
  stopSequence: number;  // 1-based monotonic order along route
  minsFromStart: number; // Cumulative scheduled minutes from sequence 1
  distanceFromStartKm: number;
}

export interface TransitNetwork {
  stops: Stop[];
  routes: Route[];
  routeStops: RouteStop[];
}
```

```typescript
// src/lib/repositories/transitRepository.ts
import type { TransitNetwork } from '@/types/transit';
import { getLocalTransitNetwork } from './localTransitRepo';
import { getSupabaseTransitNetwork } from './supabaseTransitRepo';

export async function getTransitNetwork(): Promise<TransitNetwork> {
  const useSupabase =
    process.env.TRANSIT_DATA_SOURCE === 'supabase' &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!useSupabase) {
    return getLocalTransitNetwork();
  }

  try {
    return await getSupabaseTransitNetwork();
  } catch (err) {
    // Resilient fallback keeps the commuter app usable even during DB outages
    console.error('Supabase transit fetch failed; falling back to local seed:', err);
    return getLocalTransitNetwork();
  }
}
```

### Pattern 2: Pre-Indexed Transit Graph + Guardrailed Multi-Modal Classifier

**What:** On initial load in `CommuterShell`, `buildTransitGraph(network)` compiles `stops`, `routes`, and `routeStops` into O(1) lookup maps (`stopById`, `routeById`, `orderedStopsByRoute`, `routesAtStop`). The routing engine evaluates candidate plans in strict priority tiers that enforce the **Public Transport First** rule:
1. **Tier 1 — Direct Public Transit (`direct_bus` / `direct_metro`):** Single route serving an origin-adjacent stop before a destination-adjacent stop.
2. **Tier 2 — 1-Transfer Public Transit (`one_transfer`):** Two routes sharing a valid transfer stop (preferably `isInterchange: true`) where `seqA < transferSeqA` and `transferSeqB < seqB`.
3. **Tier 3 — Smart Hybrid (`smart_hybrid`):** Walk/connector (Rapido or Namma Yatri Auto) **only** when `nearestStopDistanceKm > 1.0` OR when a first/last-mile connector eliminates a 2+ transfer chain.
4. **Tier 4 — Secondary Fair-Fare Fallback (`fair_fare_fallback`):** Point-to-point Auto/Cab estimate surfaced only as a secondary card when no convenient Tier 1/2 transit option exists (never promoted above public transit).

**When to use:** Small-to-medium regional transit networks where deterministic, explainable routing and strict policy guardrails matter more than generic shortest-path algorithms.

**Trade-offs:** Exhaustive candidate evaluation across ~25 stops and ~12 routes takes <2 ms in JS and produces rich metadata for plain-English explanations, whereas Dijkstra/RAPTOR would obscure transfer semantics without offering meaningful speed gains at this scale.

### Pattern 3: Client-Only Map Boundary with `L.divIcon` & Declarative State Sync

**What:** `MapPane.tsx` (`'use client'`) loads `TransitMap.tsx` via `next/dynamic(..., { ssr: false })`. Inside `TransitMap.tsx`, all markers use `L.divIcon` (HTML/Tailwind-styled badges for bus stops, Metro interchanges, origin/destination pins, and user GPS) rather than Leaflet's default PNG icons. A dedicated `<MapViewportSync />` component uses `useMap()` to fit bounds whenever the selected route or active Co-Pilot step changes.

**When to use:** Every Next.js App Router + React 19 + Leaflet integration.

**Trade-offs:** Eliminates the notorious missing marker image 404 bug under Turbopack (`@tailwindcss/turbopack`) and gives glassmorphism-consistent light map pins, while avoiding `leaflet-defaulticon-compatibility` workarounds.

**Example:**
```tsx
// src/components/map/MapPane.tsx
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

### Pattern 4: React 19 StrictMode-Safe Leaflet Lifecycle

**What:** In React 19 development StrictMode, mounting/unmounting `<MapContainer>` twice on the same DOM node can trigger `"Map container is already initialized"`. Guarding `<MapContainer>` behind a single client mount boundary (`MapPane` via `next/dynamic({ ssr: false })`) and keeping `<MapContainer>` mounted persistently across all 5 steps (updating only child `<Marker>`, `<Polyline>`, and `<MapViewportSync />` props rather than unmounting/remounting `<MapContainer>`) prevents re-initialization errors and preserves smooth pan/zoom animations between steps.

**When to use:** Whenever a single-page split-screen layout transitions across multiple planner steps while sharing one map canvas.

---

## Data Flow

### Request & Initialization Flow (Phase 1 vs Phase 2)

```
Browser Request (GET /)
    ↓
src/app/page.tsx (Server Component)
    ↓ calls getTransitNetwork()
    ├── [Phase 1] localTransitRepo ──▶ src/data/transitData.ts (in-memory)
    └── [Phase 2] supabaseTransitRepo ──▶ Supabase PostgreSQL (stops, routes, route_stops)
    ↓ returns TransitNetwork (plain serializable JSON)
<CommuterShell initialNetwork={network} /> (Client Component)
    ↓ useMemo()
TransitGraph (indexed lookups in browser memory)
```

### Interactive 5-Step Journey & Map Flow

```
[User Action in Step 1..5]
    │
    ├─ 1. Enter Journey (Origin, Dest, GPS, Filter)
    │       └─▶ navigator.geolocation (browser) → userCoords
    │       └─▶ haversine.findNearbyStops(userCoords | originCoords, graph)
    │
    ├─ 2. Discover Nearby Stops (Step 2)
    │       └─▶ NearbyStop[] (distanceKm, walkMins, routes[], facilities)
    │       └─▶ Updates MapPane: highlights nearby stop pins + walk radius
    │
    ├─ 3. View Routes & Compare Estimates (Steps 3 & 4)
    │       └─▶ router.planJourneys({ origin, destination, filter, graph })
    │       └─▶ Returns JourneyOption[] (Hero Transit + Hybrid + Fallback)
    │       └─▶ Selecting a card updates selectedOptionId → MapPane draws mode polylines
    │
    └─ 4. Co-Pilot Guide & Reroute (Step 5)
            └─▶ copilot.buildSteps(selectedOption, graph) → CoPilotStep[]
            └─▶ Checking/focusing a step updates activeStepIndex → MapViewportSync.flyTo()
            └─▶ "Missed Bus / Stuck?" → re-runs router from currentStopId excluding missedRouteId
```

### State Management

Keep state localized in `CommuterShell.tsx` via `useReducer` (or clean typed `useState` hooks) + URL-optional state—no Redux, Zustand, or React Query is needed in Phase 1 or Phase 2 because the entire dataset is passed once from the Server Component and all mutations are ephemeral commuter trip selections.

| State Slice | Owner | Mutated By | Read By |
|-------------|-------|------------|---------|
| `network` / `graph` | `page.tsx` → `CommuterShell` (`useMemo`) | Initial server load only | All pure engine calls & `TransitMap` |
| `journeyInput` (`origin`, `destination`, `userCoords`, `filter`) | `CommuterShell` | `JourneyInputPanel`, `TransitMap` (click stop as origin/dest) | `haversine`, `router`, `MapPane` |
| `nearbyStops` | Derived via `useMemo` | Recomputed when `origin` or `userCoords` changes | `NearbyStopsPanel`, `TransitMap` |
| `journeyOptions` | Derived via `useMemo` | Recomputed when `origin`, `destination`, or `filter` changes | `RouteResultsPanel`, `MapPane` |
| `selectedOptionId` | `CommuterShell` | `RouteResultsPanel` card click, auto-selects #1 hero route | `RouteResultsPanel`, `CoPilotGuidePanel`, `MapPane` |
| `coPilotState` (`activeStepIndex`, `completedStepIds`, `reroutedFromStopId`) | `CommuterShell` | `CoPilotGuidePanel` checklist & "Missed Bus / Stuck?" action | `CoPilotGuidePanel`, `MapPane` |
| `mobileView` (`'planner' \| 'map'`) | `CommuterShell` | Mobile floating toggle button | Responsive split-screen layout |

---

## Phase 2 Database Boundary (Supabase PostgreSQL)

### Schema Alignment (`supabase/schema.sql`)

The PostgreSQL schema mirrors `src/data/transitData.ts` 1:1 with `snake_case` columns and strict referential integrity:

- **`public.stops`**: `id text primary key`, `name text not null`, `area text not null`, `lat double precision not null`, `lng double precision not null`, `landmark text not null`, `is_interchange boolean not null default false`, `has_shelter boolean not null default false`, `has_seating boolean not null default false`, `has_lighting boolean not null default false`, `is_wheelchair_accessible boolean not null default false`.
- **`public.routes`**: `id text primary key`, `code text not null unique`, `name text not null`, `mode text not null check (mode in ('bus', 'metro'))`, `base_fare_inr integer not null`, `fare_per_stop_inr integer not null`, `headway_mins integer not null`, `color_hex text not null`.
- **`public.route_stops`**: `id bigserial primary key`, `route_id text not null references public.routes(id) on delete cascade`, `stop_id text not null references public.stops(id) on delete cascade`, `stop_sequence integer not null check (stop_sequence > 0)`, `mins_from_start integer not null check (mins_from_start >= 0)`, `distance_from_start_km double precision not null check (distance_from_start_km >= 0)`, `unique (route_id, stop_sequence)`.

### Security & Caching Boundary

- **RLS Policy:** Enable Row Level Security on all three tables with a single `FOR SELECT TO anon, authenticated USING (true)` policy. No `INSERT`/`UPDATE`/`DELETE` policies are exposed to public roles.
- **Server-Only Queries:** `supabaseTransitRepo.ts` imports `'server-only'` (or runs strictly inside Server Components) and performs 3 parallel `.select('*')` queries via `Promise.all()`, mapping `snake_case` rows into `TransitNetwork`.
- **Caching:** Export `revalidate = 300` (or `unstable_cache` with tag `'transit-network'`) on `src/app/page.tsx` so Vercel serves cached SSR HTML globally while picking up DB edits within 5 minutes.

---

## Suggested Build Order

Dependencies flow strictly bottom-up from types and relational seed data to pure domain logic, then UI shell + map, and finally Supabase + external deep links:

```
Phase 1 (Walking Prototype)
  1. src/types/transit.ts          (Canonical relational + domain contracts)
  2. src/data/transitData.ts       (20–25 Bengaluru stops, 10–12 routes, route_stops)
  3. src/lib/repositories/         (localTransitRepo + TransitRepository interface)
  4. src/lib/transit/              (haversine → graph → router → copilot, unit-tested)
  5. src/components/map/           (MapSkeleton → TransitMap → MapPane ssr:false)
  6. src/components/planner/ + CommuterShell + src/app/page.tsx (5-step split-screen UI)

Phase 2 (Supabase Backend)
  7. supabase/schema.sql + seed.sql (1:1 DDL, RLS read policies, seed data)
  8. src/lib/supabase/server.ts + supabaseTransitRepo.ts + env toggle

Phase 3 (Polish & Deploy)
  9. src/lib/transit/deeplinks.ts + DeepLinkActions (Google Maps / Uber / Rapido)
 10. Mobile QA, empty/error states, Vercel env + build verification
```

**Why this order matters for roadmap phasing:**
- Steps 1–4 require zero UI or external services and validate the entire Public Transport First routing logic early.
- Building `MapPane` + `TransitMap` before or alongside `CommuterShell` surfaces React 19 / Leaflet / Turbopack CSS issues immediately in isolation.
- Putting `TransitRepository` in Step 3 makes Phase 2 (`supabaseTransitRepo.ts`) a drop-in server swap with zero UI refactoring.

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 0–1k daily commuters (Corridor MVP: 25 stops, 12 routes) | Current design is optimal: Server Component fetches ~30 KB once (cached via ISR), all routing runs in-browser in <2 ms. |
| 1k–100k commuters (City-wide expansion: 500+ stops, 200+ routes) | Move `router.ts` execution behind a Next.js Route Handler (`/api/plan`) or Supabase RPC/PostGIS (`ST_DWithin`) so the client doesn't download the full network graph; keep `src/lib/transit/` pure so the exact same routing functions run on the server. |
| 100k+ commuters / Live GTFS-RT | Introduce PostGIS spatial indexes, server-side RAPTOR/CSA routing cache, and Redis/edge caching for live headway updates. |

### Scaling Priorities

1. **First bottleneck (if dataset grows >200 routes):** Client bundle payload of `initialNetwork` props. Fix by moving `findNearbyStops` and `planJourneys` into a Server Action or `/api/routes/plan` endpoint—zero rewrite of `src/lib/transit/` needed because it is already pure TypeScript.
2. **Second bottleneck (Supabase free-tier connection/egress limits):** Uncached per-request Supabase reads. Fix by ensuring `page.tsx` uses ISR (`revalidate = 300`) or `use cache` so 99% of traffic hits Vercel's Data Cache rather than Supabase directly.

---

## Anti-Patterns

### Anti-Pattern 1: Importing `leaflet` or `next/dynamic(..., { ssr: false })` inside a Server Component

**What people do:** Put `const TransitMap = dynamic(() => import('@/components/map/TransitMap'), { ssr: false })` directly in `src/app/page.tsx`.
**Why it's wrong:** Next.js 16 App Router throws a build/runtime error because `ssr: false` is disallowed in Server Components (`node_modules/next/dist/docs/app/guides/lazy-loading.md`).
**Do this instead:** Keep `page.tsx` as a Server Component, pass `initialNetwork` into `CommuterShell` (`'use client'`), and perform the `dynamic(..., { ssr: false })` import inside `MapPane.tsx` (`'use client'`).

### Anti-Pattern 2: Coupling Routing Logic to React Components or Supabase Queries

**What people do:** Run Haversine math inside JSX components or embed `.from('route_stops').select(...)` calls inside `useEffect` when the user clicks "Find Routes".
**Why it's wrong:** Creates UI flicker, network waterfalls on every filter toggle (`Cheapest` / `Balanced` / `Fewest Transfers`), breaks offline Phase 1 mode, and makes `"Missed Bus / Stuck?"` rerouting sluggish.
**Do this instead:** Keep all routing/Haversine/Co-Pilot logic in pure functions under `src/lib/transit/` operating on an indexed `TransitGraph`, fed by a single `TransitRepository` boundary.

### Anti-Pattern 3: Unmounting `<MapContainer>` Across Steps

**What people do:** Conditionally render `<MapPane />` only on Step 5, or give `<MapContainer>` a dynamic `key` that changes on every route click.
**Why it's wrong:** Destroys tile cache, causes jarring map flashes, and increases risk of React 19 StrictMode `"Map container is already initialized"` errors.
**Do this instead:** Keep `<MapContainer>` mounted persistently in the split-screen right pane (or toggled via CSS visibility on mobile) and update child `<Marker>`, `<Polyline>`, and `<MapViewportSync />` declaratively.

### Anti-Pattern 4: Surfacing Ride-Hailing via Client-Side Defaults Before Transit Checks

**What people do:** Always return a Rapido/Uber card alongside bus/metro routes for convenience.
**Why it's wrong:** Directly violates the project's **Public Transport First** guardrail (SDG 11 & SDG 9).
**Do this instead:** Enforce eligibility gates inside `router.ts` (`nearestStopDistanceKm > 1.0` or `transfers >= 2` for Smart Hybrid; `heroRoutes.length === 0` or explicitly poor direct coverage for Secondary Fair-Fare Fallback) so UI components simply render the pre-classified tiers.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| OpenStreetMap Tile Server | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` inside Leaflet `<TileLayer>` | Free, zero API key; include standard OSM attribution string |
| Browser Geolocation API | `navigator.geolocation.getCurrentPosition` triggered explicitly on user tap ("Use My Location") | Always handle permission denial / timeout gracefully by falling back to manual stop/area selection |
| Supabase (PostgreSQL) — Phase 2 | Server-only `@supabase/supabase-js` client (`persistSession: false`) with public read-only RLS | Guard behind env vars so Phase 1 works with zero `.env` setup |
| Google Maps / Uber / Rapido — Phase 3 | Outbound `https://` universal deep links generated by `deeplinks.ts` with `lat,lng` query params | No SDKs or private API keys required; opens in new tab / native mobile app |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `page.tsx` ↔ `transitRepository` | Async `getTransitNetwork(): Promise<TransitNetwork>` | Server-only boundary; Phase 1 local vs Phase 2 Supabase hidden here |
| `CommuterShell` ↔ `src/lib/transit/*` | Synchronous pure function calls (`planJourneys`, `findNearbyStops`, `buildCoPilotSteps`) | Deterministic, <2 ms, zero side effects |
| `CommuterShell` ↔ `MapPane` | Declarative React props (`stops`, `nearbyStops`, `selectedOption`, `activeStep`, `onSelectStop`) | Unidirectional data down, callback events up; Leaflet instance stays encapsulated inside `TransitMap` |

---

## Sources

- Local Next.js `16.5.0` documentation: `node_modules/next/dist/docs/app/guides/lazy-loading.md`, `node_modules/next/dist/docs/app/getting-started/server-and-client-components.md`, `node_modules/next/dist/docs/app/getting-started/fetching-data.md`
- Project specification & constraints: `D:/Community_project/BRIEF.md`, `D:/Community_project/.planning/PROJECT.md`, `D:/Community_project/tsconfig.json`, `D:/Community_project/package.json`
- Verified React 19 + `react-leaflet` + Next.js App Router SSR/StrictMode & Supabase RLS public repository patterns

---
*Architecture research for: Local Public Transportation Information & Route Assistance System (1BCP308)*
*Researched: 2026-12-06*
