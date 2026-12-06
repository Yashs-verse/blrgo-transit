# Pitfalls Research

**Domain:** Multimodal Public Transit Web Application (Next.js 16 + React 19 + Tailwind v4 + Leaflet/OSM + Supabase PostgreSQL — North-to-Central Bengaluru Corridor)
**Researched:** 2026-12-06
**Confidence:** HIGH (verified against installed `next@16.5.0`, `react@19.3.1`, `tailwindcss@4.3.3`, `next.config.ts`, `src/app/globals.css`, bundled Next.js 16 docs, and official library documentation)

---

## Critical Pitfalls

### Pitfall 1: `next/dynamic({ ssr: false })` in Server Components & React 19 Strict Mode Map Double-Initialization

**What goes wrong:**
1. Importing `TransitMap` via `dynamic(() => import(...), { ssr: false })` directly inside `src/app/page.tsx` (a Server Component by default) fails the build with: `ssr: false is not allowed with next/dynamic in Server Components`.
2. Installing `react-leaflet@4.x` with `react@19.3.1` fails `npm install` (`ERESOLVE` peer dependency conflict) or crashes at runtime.
3. In development (and under Next.js 16's `cacheComponents: true` `<Activity>` route preservation), React 19 Strict Mode executes a mount → unmount → remount cycle on initial render, throwing `Error: Map container is already initialized` or leaving orphaned Leaflet event listeners when `dynamic(...)` is re-created inside render or `L.map()` lacks cleanup.

**Why it happens:**
Leaflet reads `window` and `document` at module evaluation time, so it cannot run during Server Component rendering. Next.js 16 forbids `ssr: false` inside Server Components. Simultaneously, React 19 Strict Mode intentionally double-invokes mount effects in dev, and `react-leaflet` v4 targeted React 18 rather than React 19 (`react-leaflet` v5+ is required for React 19). Additionally, `next.config.ts` in this repository has `cacheComponents: true`, which uses React `<Activity>` to hide/show routes and re-run effects without full DOM unmounts.

**How to avoid:**
1. Pin `react-leaflet@^5.0.0` (React 19 compatible) alongside `leaflet` and `@types/leaflet`.
2. Place `dynamic(() => import('./TransitMap'), { ssr: false, loading: () => <MapSkeleton /> })` **at module scope** inside a dedicated `'use client'` wrapper component (e.g., `src/components/map/TransitMapClient.tsx`), never inside a Server Component (`page.tsx`) and never inside a component render body without `useMemo`/module-level hoisting.
3. Never mutate parent props or call `L.map()` directly without a `useEffect` cleanup calling `map.remove()` and resetting the ref; inside `react-leaflet`, give `<MapContainer>` a stable key/mount boundary so state changes (selected route, active step) update child layers (`<Polyline>`, `<Marker>`) rather than remounting `<MapContainer>`.

**Warning signs:**
- `npm install` reports peer dependency errors between `react@19.3.1` and `react-leaflet`.
- `next build` or `next dev` throws `ssr: false is not allowed with next/dynamic in Server Components`.
- Browser console throws `Map container is already initialized` during dev hot-reloads or route tab switches.

**Phase to address:**
Phase 1 (Walking Prototype — when scaffolding the Leaflet map wrapper and split-screen layout).

---

### Pitfall 2: Broken Default Leaflet Marker Icons Under Next.js 16 Turbopack

**What goes wrong:**
Default Leaflet `<Marker>` pins render as broken image icons (`404` on `/marker-icon.png` or `marker-shadow.png`), or markers appear invisible on the map while popups still open at empty coordinates.

**Why it happens:**
Next.js 16 runs Turbopack by default for both `next dev` and `next build` (and `next.config.ts` explicitly configures `turbopack`). Leaflet's `L.Icon.Default` constructs icon URLs dynamically by inspecting CSS `background-image` paths via `_getIconUrl`, which breaks when CSS and image assets are bundled/hashed by Turbopack or Webpack.

**How to avoid:**
1. **Preferred for transit UI:** Do not rely on `L.Icon.Default` for stops, hubs, or the user's GPS pin. Use `L.divIcon` with crisp inline SVGs / Tailwind-styled badges (distinct icons/colors for BMTC Bus stops, Namma Metro stations, Interchange hubs, Origin/Destination pins, and live GPS pulse). Zero image-asset path resolution is needed, and map readability improves dramatically.
2. **If `L.Icon.Default` is ever used as a fallback:** Delete `_getIconUrl` and point `L.Icon.Default.mergeOptions(...)` to deterministic local assets copied into `public/leaflet/` (`iconUrl: '/leaflet/marker-icon.png'`, `iconRetinaUrl: '/leaflet/marker-icon-2x.png'`, `shadowUrl: '/leaflet/marker-shadow.png'`)—avoid external `unpkg.com` URLs that fail on slow/offline Indian mobile networks.

**Warning signs:**
- Network tab shows `404` requests for `marker-icon.png` or `marker-icon-2x.png`.
- Stop coordinates appear clickable on the map but display a small broken-image box.

**Phase to address:**
Phase 1 (Walking Prototype — during initial map marker implementation).

---

### Pitfall 3: Tailwind CSS v4 Cascade Layer Conflicts, Starter Dark-Mode Leakage, and Glassmorphism `z-index` Collisions

**What goes wrong:**
1. Leaflet map tiles render misaligned, stretched, or with visible grid seams because Tailwind v4 Preflight (`img { max-width: 100%; height: auto; }`) overrides Leaflet's tile image sizing.
2. Floating glassmorphism cards (`backdrop-blur-md bg-white/80`) placed over the map either get painted *underneath* Leaflet controls/popups or lose their blur effect.
3. The starter `src/app/globals.css` and `src/app/page.tsx` already contain `@media (prefers-color-scheme: dark)` (`--background: #0a0a0a`) and `dark:*` classes—if not stripped, commuters whose phone OS is set to dark mode get a broken hybrid dark/light theme that violates the strict **Minimalist Light Glassmorphism** UI rule and ruins text contrast on translucent white cards.

**Why it happens:**
This project uses `tailwindcss@4.3.3` with `@tailwindcss/turbopack` (`@import "tailwindcss";` in `src/app/globals.css`). Tailwind v4 relies on native CSS `@layer` rules (`theme`, `base`, `components`, `utilities`). Importing unlayered `leaflet/dist/leaflet.css` injects styles outside the cascade layer hierarchy or conflicts with Preflight resets. Meanwhile, Leaflet hardcodes pane `z-index` values from `200` (tiles) up to `700` (popups) and `800–1000` (controls/attribution), and CSS `backdrop-filter` creates a new stacking context.

**How to avoid:**
1. Define explicit cascade layers at the top of `src/app/globals.css` and import Leaflet CSS inside its own controlled layer:
   ```css
   @layer theme, base, leaflet, components, utilities;
   @import "tailwindcss";
   @import "leaflet/dist/leaflet.css" layer(leaflet);

   @layer base {
     .leaflet-container img {
       max-width: none !important;
       max-height: none !important;
     }
   }
   ```
2. Remove the `@media (prefers-color-scheme: dark)` block from `src/app/globals.css` immediately and lock `:root` tokens to the light glassmorphism palette (with `color-scheme: light` on `<html>`).
3. Give any floating glass overlays rendered above the map container `z-[1000]` or `z-[1100]` (with fallback `bg-white/90` alongside `backdrop-blur-md` for older mobile GPUs), and ensure Leaflet's container has an explicit `isolation: isolate` / `z-0` wrapper so Leaflet's internal `z-index: 400–800` panes never escape into page-level modals or sticky headers.

**Warning signs:**
- Map tiles look squished, clipped, or show white grid lines on desktop/mobile.
- Floating route summary pills or "Missed Bus / Stuck?" modals appear behind Leaflet zoom controls or markers.
- Opening the app on a dark-mode phone shows black backgrounds behind translucent white cards.

**Phase to address:**
Phase 1 (Walking Prototype — CSS foundation and map/panel layout setup).

---

### Pitfall 4: Next.js 16 `cacheComponents: true` Breaking `@supabase/ssr` & Silent Empty Reads from Missing RLS Policies

**What goes wrong:**
1. Enabling Supabase server queries with `createServerClient` + `cookies()` in Phase 2 crashes `next build` with: `Error: Uncached data was accessed outside of <Suspense>`—because `next.config.ts` in this repo **already has `cacheComponents: true` and `partialPrefetching: true` enabled**.
2. Wrapping a `cookies()`-based Supabase client inside `"use cache"` fails at build/runtime because request-time APIs (`cookies()`, `headers()`) are disallowed inside `"use cache"`.
3. Enabling PostgreSQL Row Level Security (RLS) on `stops`, `routes`, and `route_stops` without creating explicit `SELECT` policies for the `anon` role returns HTTP `200 OK` with `data: []` (zero rows), making the app look like "no stops nearby" with zero error logs.
4. Putting auth/session refresh in a `middleware.ts` file triggers Next.js 16 deprecation warnings or runtime mismatches (Next.js 16 uses `proxy.ts` on Node.js runtime, not Edge `middleware.ts`), and synchronous `cookies()` calls throw type/runtime errors.

**Why it happens:**
With `cacheComponents: true` in Next.js 16, routes prerender a static shell and enforce explicit boundaries (`<Suspense>` for dynamic/cookie-bound reads, `"use cache"` for shared cached data). For a public transit app whose core tables (`stops`, `routes`, `route_stops`) are **public, unauthenticated read-only data**, using a cookie-reading `createServerClient` couples every transit lookup to dynamic request cookies unnecessarily. Meanwhile, PostgreSQL RLS defaults to **deny-all** when enabled without policies.

**How to avoid:**
1. Separate **public transit catalog reads** from any future **user-scoped requests**:
   - Create a lightweight, cookie-less server/public client (`createClient(url, anonKey)` without `cookies()`) for reading `stops`, `routes`, and `route_stops`, and cache it with `"use cache"` + `cacheLife(...)` / `cacheTag('transit-data')`.
   - If user-specific state is added later via `@supabase/ssr` `createServerClient` + `await cookies()`, wrap only that leaf component in `<Suspense>`.
2. Always include explicit public-read RLS policies in the Phase 2 SQL migration:
   ```sql
   ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
   CREATE POLICY "Public read stops" ON public.stops FOR SELECT TO anon, authenticated USING (true);
   -- Repeat for routes and route_stops
   ```
   And never write `INSERT`/`UPDATE`/`DELETE` policies for `anon` or expose `SUPABASE_SERVICE_ROLE_KEY` in `NEXT_PUBLIC_*`.
3. Keep Phase 1's TypeScript seed (`src/data/transitData.ts`) and Phase 2's SQL schema (`stops`, `routes`, `route_stops`) strictly 1:1 in column names, types, and snake_case/camelCase mapping adapter, with an automatic fallback or clear error state if Supabase env vars are missing or unreachable.
4. If session middleware is ever needed, use `proxy.ts` (`export function proxy(...)`) per Next.js 16 conventions, not deprecated `middleware.ts`.

**Warning signs:**
- `next build` fails immediately upon adding `@supabase/ssr` with `Uncached data was accessed outside of <Suspense>`.
- Supabase queries return `{ data: [], error: null }` even though rows exist in the Supabase Table Editor.
- TypeScript complains that `cookies().getAll` does not exist on `Promise<ReadonlyRequestCookies>`.

**Phase to address:**
Phase 2 (Supabase Backend — schema, RLS SQL, and live client wiring), with 1:1 data contract established in Phase 1.

---

### Pitfall 5: Haversine, Directionality, Transfer Graph, and Guardrail Bugs in Bengaluru Multi-Modal Routing

**What goes wrong:**
1. **Linear vs. Walking Distance Error:** Raw Haversine distance (`d`) says a bus stop across NH-44 / Bellary Road (e.g., Hebbal / Jakkur / Kogilu Cross) or across railway tracks (Yeshwantpur / Yelahanka) is 250 m away (`3 min walk`), when the pedestrian skywalk/underpass detour is 700–900 m (`10–12 min walk`), or triggers/misses the `>1 km` Last-Mile connector rule inconsistently.
2. **Wrong-Direction / Return-Trip Failure:** If `route_stops` stores only one sequence (`stop_order: 1..N` from Rajanukunte → Majestic), searching the reverse trip (Majestic → Yelahanka) either returns **zero routes** or—if the router ignores `stop_order` directionality—puts the commuter on a unidirectional/loop route going the wrong way or calculates negative segment durations.
3. **Transfer Loop & False Hub Connections:** A 1-transfer search (`Route A -> Transfer Stop T -> Route B`) matches `T === origin`, `T === destination`, `Route A === Route B`, or transfers between `Majestic Bus Stand (KBS)` and `Kempegowda Majestic Metro` assuming `0 min` walk when they are actually ~400–500 m (5–7 min walk via subway) apart.
4. **Guardrail Inversion (`Public Transport First`):** Naive Dijkstra/cost-sorting without mode penalties allows a direct Rapido/Auto/Uber fallback or aggressive first-mile cab to rank **above** a valid BMTC Bus or BMTC+Metro 1-transfer route in `Balanced` or `Fewest Transfers` modes, violating `BRIEF.md` Guardrail #1 and #2.

**Why it happens:**
A 20–25 stop corridor graph looks deceptively simple, so developers often treat `route_stops` as an undirected graph or run unguarded nested loops over stops without modeling travel direction, hub interchange walk penalties, realistic pedestrian detour multipliers, and strict route-tier ranking.

**How to avoid:**
1. **Apply a pedestrian detour factor:** Multiply raw Haversine distance by `1.35` when estimating walking distance/time (`walkMinutes = Math.ceil((haversineKm * 1.35 * 1000) / 75)`), and display straight-line vs. estimated walk clearly so commuters aren't surprised at flyovers. Use raw or adjusted distance consistently for the `>1 km` First/Last-Mile connector rule (document which threshold is canonical).
2. **Enforce directional sequences in `route_stops`:** Either model explicit `direction: 'outbound' | 'inbound'` rows in `route_stops`, or mark bidirectional routes explicitly (`is_bidirectional: true`) and check `Math.abs(destOrder - origOrder) > 0` while slicing intermediate stops in the *correct forward or reverse sequence* so the Co-Pilot checklist lists stops in true boarding-to-alighting order!
3. **Model hub interchanges explicitly:** Link nearby interchange pairs (e.g., `Majestic Bus Stand` ↔ `Majestic Metro`, `Yeshwantpur Bus Stop` ↔ `Yeshwantpur Metro`) with explicit walk-transfer edges (`walkMeters: 450`, `walkMinutes: 6`, plain-English subway/gate landmark guidance) rather than assuming instant teleportation or failing to connect Bus-to-Metro routes.
4. **Enforce tiered ranking over raw weighting:** Classify every candidate itinerary into explicit priority tiers matching `BRIEF.md`:
   - Tier 1: Direct BMTC Bus / Direct Namma Metro
   - Tier 2: 1-Transfer Bus/Metro (Bus→Bus, Bus→Metro, Metro→Bus)
   - Tier 3: Smart Hybrid (Bus/Metro + Rapido/Auto First/Last-Mile **only** when origin/destination >1 km from nearest corridor stop OR when eliminating 2+ transfers)
   - Tier 4: Secondary Fair-Fare Fallback (Auto/Bike-taxi/Cab shown in a clearly separated secondary section **only** when no reasonable Tier 1–3 public transit option exists or as an explicit fallback).
   Sort by `Cheapest` / `Balanced` / `Fewest Transfers` **within** public transit tiers first so ride-hailing never dethrones BMTC/Metro.

**Warning signs:**
- Searching `Majestic → Yelahanka` returns fewer routes than `Yelahanka → Majestic`, or lists stops in reverse order in the Co-Pilot checklist.
- Co-Pilot suggests transferring at the destination stop itself, or taking Route `500D` → `500D`.
- A `Fewest Transfers` query ranks a direct Uber/Rapido ride #1 ahead of a 1-transfer BMTC+Metro route.

**Phase to address:**
Phase 1 (Walking Prototype — deterministic routing engine & unit tests on bidirectional North↔Central Bengaluru pairs), preserved identically in Phase 2 SQL seed data.

---

### Pitfall 6: Mobile Browser Geolocation Failures, Outside-Corridor GPS Snapping, and Hidden-Container Gray Map Tiles

**What goes wrong:**
1. Tapping "Use My Location" on mobile Safari/Chrome hangs for 20+ seconds or fails with `TimeoutError (Code 3)` indoors or under flyovers when `enableHighAccuracy: true` is forced without fallback.
2. Testing the dev server on a phone over local LAN (`http://192.168.x.x:3000`) fails silently because `navigator.geolocation` requires a **Secure Context (HTTPS)** on non-localhost origins.
3. A user outside the curated North-to-Central Bengaluru corridor (e.g., testing from Whitefield, Electronic City, or another city) clicks "Use My Location" and gets silently snapped to the nearest corridor stop 25 km away, showing `"Walk 312 mins (25.4 km) to Indiranagar"`.
4. On mobile screens where the Leaflet map lives inside a tab, drawer, or conditional toggle (`hidden md:block`), switching to the map view renders gray/blank tiles or off-center polylines because Leaflet initialized while the container measured `0x0`.

**Why it happens:**
HTML5 Geolocation prioritizes hardware GPS when `enableHighAccuracy: true`, which stalls inside buildings/tunnels. Mobile browsers also require an explicit user gesture (`onClick`) and HTTPS. Meanwhile, Leaflet calculates viewport tile coordinates once on mount and does not automatically observe CSS `display: none` → `block` transitions or split-screen drawer resizes.

**How to avoid:**
1. **Two-step geolocation with explicit error UX:** Trigger `navigator.geolocation.getCurrentPosition` strictly from button `onClick`, with `enableHighAccuracy: true, timeout: 6000, maximumAge: 30000`. On `TIMEOUT` (Code 3), automatically retry once with `enableHighAccuracy: false, timeout: 8000`. On `PERMISSION_DENIED` or insecure-context failure, surface an inline light-banner prompt to pick an origin stop manually (never block the flow).
2. **Corridor geofence guard:** If the user's GPS coordinates are `> 5 km` from the nearest seeded corridor stop, display a friendly notice (*"You appear to be outside our North-to-Central Bengaluru corridor — select a starting stop below or preview from nearest hub"*) instead of showing a 3-hour walking leg.
3. **Auto-resize Leaflet via `ResizeObserver`:** Attach a `MapResizeObserver` child component inside `<MapContainer>` using `useMap()` + `ResizeObserver` to call `map.invalidateSize()` whenever the container dimensions change (mobile tab toggle, sheet expansion, or window resize), and call `map.fitBounds(routeBounds, { padding: [36, 36] })` after `invalidateSize()`.

**Warning signs:**
- "Use My Location" spinner spins forever indoors or throws unhandled console errors on iOS Safari.
- Switching from "Route List" to "Map View" on mobile `<768px` shows only the top-left corner of the map and gray tiles everywhere else.

**Phase to address:**
Phase 1 (Walking Prototype — GPS hook & responsive mobile map toggle) and Phase 3 (Polish & Deploy — physical mobile HTTPS QA on Vercel preview URL).

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Hardcoding UI-specific shapes in `src/data/transitData.ts` instead of matching PostgreSQL `stops` / `routes` / `route_stops` schema | Faster Phase 1 component coding | Rewriting the routing engine and all UI props during Phase 2 Supabase migration | **Never** — Phase 1 types must mirror the Phase 2 SQL schema 1:1 |
| Storing route geometry as only 2 endpoints (`origin → dest`) instead of ordered intermediate `route_stops` | Fewer coordinates to seed initially | Map polylines cut straight across buildings/lakes instead of following Bengaluru roads/metro lines; Co-Pilot cannot list intermediate stops | **Never** — seed full ordered `route_stops` per route |
| Using `L.Icon.Default` pointing to `unpkg.com` CDN PNGs | 3-line fix for missing marker icons | Fails offline or on flaky 3G/4G commutes; mismatches minimalist light UI | Only during initial 1-hour spike; replace with `L.divIcon` or local `/public` SVGs before Phase 1 completion |
| Disabling `reactStrictMode` in `next.config.ts` to silence Leaflet double-init error | Hides `Map container is already initialized` in dev | Masks real cleanup leaks that resurface under Next.js 16 `<Activity>` route caching in production | **Never** — fix the dynamic wrapper/cleanup properly |
| Using raw Haversine straight-line distance for both walking time and fare estimation | Simpler math (`1` helper function) | Underestimates flyover/track crossing walks in Bengaluru by 30–50% | Acceptable only if paired with an explicit `1.35x` pedestrian detour multiplier |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| **OpenStreetMap Tiles (`tile.openstreetmap.org`)** | Using `http://` tile URLs or setting `Referrer-Policy: no-referrer` in Vercel/Next headers, causing OSM to return `403 Access Blocked` in production | Always use `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, include proper OSM attribution, and set `referrerPolicy: 'strict-origin-when-cross-origin'` (on both `next.config.ts` headers if customized and `<TileLayer>`) |
| **Next.js 16 `cacheComponents` + Supabase** | Calling `createServerClient` (`cookies()`) inside root pages/layouts without `<Suspense>`, or inside `"use cache"` | Use a cookie-less anon client inside `"use cache"` for public `stops`/`routes`/`route_stops` reads; isolate any cookie-dependent client inside `<Suspense>` |
| **Supabase PostgreSQL RLS** | Enabling RLS on transit tables and forgetting `TO anon` `SELECT` policies, causing silent `[]` results | Write explicit `FOR SELECT TO anon, authenticated USING (true)` policies for `stops`, `routes`, `route_stops` and verify with unauthenticated curl/client query |
| **Google Maps & Uber Deep Links (Phase 3)** | Hardcoding `uber://` custom scheme (fails on desktop/iOS without app) or passing stop *names* instead of `lat,lng` coordinates (ambiguous Bengaluru names like "Hebbal" or "SVIT") | Use universal HTTPS links (`https://m.uber.com/ul/?action=setPickup&...` and `https://www.google.com/maps/dir/?api=1&origin=LAT,LNG&destination=LAT,LNG&travelmode=transit`) with exact `lat,lng` coordinates and `target="_blank" rel="noopener noreferrer"` |
| **Vercel Environment Variables** | Leaving `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` missing on Vercel preview deployments or crashing at build time with `!` non-null assertions | Validate env vars gracefully and fall back cleanly (or fail with a clear diagnostic) rather than crashing static prerendering |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| **Client-side N×M×K route recalculation on every keystroke/hover** | Input lag when typing in Origin/Destination search or toggling route priority filters | Memoize the transit graph index once (`useMemo` keyed on transit dataset) and compute routes only when `(origin, destination, priority)` changes | Noticeable jank at >30 routes or on low-end Android phones (`<4 GB` RAM) |
| **Un-memoized `<Polyline>` / `<Marker>` arrays inside `<MapContainer>`** | Map stutters, flickers, or resets zoom/pan whenever user checks off a Co-Pilot stop | Memoize route coordinates/markers and separate interactive checklist state from map layer props; use `useMap().panTo()` only on explicit step clicks | Immediately visible during Step 5 Co-Pilot checklist interactions |
| **Fetching `stops` + `routes` + `route_stops` via N+1 sequential queries in Phase 2** | 500–1200 ms waterfall on initial load over Indian 4G mobile connections | Fetch all 3 tables in parallel (`Promise.all`) or via a single relational Supabase query (`routes(..., route_stops(*, stops(*)))`) cached with `"use cache"` | Every cold page load on mobile data |
| **Heavy CSS `backdrop-blur-xl` across 15+ stacked list cards over an interactive map** | Dropped scroll FPS (<30 fps) and GPU thermal throttling on mid-range Android Chrome | Use `backdrop-blur-md` sparingly on primary floating containers/headers, and solid/high-opacity `bg-white/92` on long scrollable lists | >10 glass cards scrolling simultaneously over live Leaflet canvas/SVG panes |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Exposing `SUPABASE_SERVICE_ROLE_KEY` in `NEXT_PUBLIC_*` or client bundles | Anyone inspecting browser JS gains full admin bypass over PostgreSQL RLS | Keep service role key strictly out of `NEXT_PUBLIC_*` and unnecessary in runtime if seeding runs via Supabase SQL Editor / CLI |
| Creating permissive `INSERT`/`UPDATE`/`DELETE` RLS policies for `anon` on `stops`/`routes` | Unauthenticated visitors can corrupt or wipe Bengaluru transit stop/route data via PostgREST | Grant `SELECT` only (`FOR SELECT TO anon, authenticated USING (true)`); keep write access restricted to admin/SQL migrations |
| Rendering unescaped landmark/stop strings via `dangerouslySetInnerHTML` in Leaflet `bindPopup` or `divIcon` HTML strings | DOM XSS if Phase 2 database rows ever contain user-submitted or unvalidated strings | Use `react-leaflet` JSX `<Popup>` / `<Tooltip>` components instead of raw HTML string concatenation in `L.popup().setContent(...)` |
| Missing `rel="noopener noreferrer"` on external Uber / Google Maps deep links | Tabnabbing / opener exposure on older mobile webviews | Always attach `target="_blank" rel="noopener noreferrer"` on external transit/ride deep links |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| **Showing raw BMTC numbers without direction/landmark context** | Newcomers at Majestic or Hebbal board the right bus number (`500D`, `285M`, `KIA-9`) going the **opposite direction** | Display `"Towards Majestic (Platform / Opposite Esteem Mall)"` with plain-English boarding landmarks in Step 3 & Step 5 Co-Pilot |
| **Showing straight-line Haversine as exact walking distance** | Commuter trusts `"3 min walk"` but faces an 11-minute detour across a busy NH-44 flyover or Yeshwantpur rail crossing | Apply `1.35x` pedestrian detour factor and label it `"~8 min walk (approx.)"` with landmark cues |
| **Hiding the `"Missed Bus / Stuck?"` helper behind deep menus** | Stressful panic when a bus skips a stop at Mekhri Circle or Kogilu Cross | Place `"Missed Bus / Stuck?"` as a prominent secondary action inside Step 5 Co-Pilot that recalculates alternatives from the **current stop** (next bus, 1-transfer metro pivot, or fair-fare fallback) |
| **Showing vague ride-hail estimates without fair-fare guardrails** | Auto drivers quote ₹400 for a 3 km hop when fair meter/Namma Yatri fare is ₹50–₹70 | Display transparent ₹ fare ranges (`Base + ₹/km` benchmark) clearly labeled as First/Last-Mile or Secondary Fallback only |
| **Desktop-only split-screen map clipping on 375px mobile viewports** | Map shrinks to a 150px strip or pushes the 5-step planner off-screen | Use a mobile-first segmented toggle (`Steps / List` vs `Map` or collapsible bottom sheet) below `md`/`lg`, and split-screen (`left planner / right map`) on desktop |

---

## "Looks Done But Isn't" Checklist

- [ ] **Bidirectional Corridor Routing:** Tested both `North → Central` (e.g., `Rajanukunte → Indiranagar`, `SVIT Gate → MG Road Metro`) AND `Central → North` (`Majestic → Yelahanka New Town`, `MG Road → Manyata Tech Park`) — verify intermediate stops appear in exact boarding-to-alighting order.
- [ ] **Public Transport First Guardrail:** Verified that for every corridor pair with a Direct or 1-Transfer BMTC/Metro route, Rapido/Auto/Uber never appear as the primary hero route regardless of `Cheapest`, `Balanced`, or `Fewest Transfers` filter.
- [ ] **First/Last-Mile `>1 km` Boundary:** Tested origins `0.4 km` vs `1.6 km` from the nearest stop — verify First-Mile connector appears only at `>1 km` (or when avoiding 2+ transfers).
- [ ] **Supabase Anonymous Read Verification:** Verified `stops`, `routes`, and `route_stops` return full rows when queried with **only** `NEXT_PUBLIC_SUPABASE_ANON_KEY` (no logged-in session) and `next build` passes with `cacheComponents: true`.
- [ ] **Mobile Viewport & Map Resize QA:** Tested at `375×812` in browser devtools and on a real phone over HTTPS (Vercel preview): toggling Map/List views renders full crisp OSM tiles with zero gray patches and legible light glassmorphism contrast.
- [ ] **Dark-Mode OS Independence:** Tested with OS/browser `prefers-color-scheme: dark` enabled — app remains strictly on the clean minimalist light theme with readable dark slate text on translucent white surfaces.
- [ ] **Geolocation Fallback Paths:** Tested GPS `Permission Denied`, `Timeout`, and out-of-corridor coordinates (`>5 km` away) — all degrade gracefully without crashes or 300-minute walk suggestions.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| `next build` fails due to `cacheComponents: true` + `cookies()` in Supabase server client | LOW | Switch public transit reads to a cookie-less Supabase anon client wrapped in `"use cache"`, or wrap cookie-dependent components in `<Suspense>`. |
| `Map container is already initialized` in React 19 Strict Mode | LOW | Move `dynamic(..., { ssr: false })` to module scope in a `'use client'` wrapper, stabilize `<MapContainer>` key, and move dynamic route props into child layers. |
| Leaflet tiles warped or glass cards hidden behind map controls | LOW | Add `@layer theme, base, leaflet, components, utilities;` in `globals.css`, apply `max-width: none !important` on `.leaflet-container img`, and bump overlay `z-[1000]`. |
| Bidirectional routing returns empty or reversed stop checklists | MEDIUM | Add explicit `direction` / reverse-slice logic in the routing engine + unit tests across 8+ corridor origin-destination pairs; if already seeded in Supabase, run an additive SQL migration/update on `route_stops`. |
| Gray map tiles on mobile view switch | LOW | Add a `ResizeObserver` child component calling `map.invalidateSize()` followed by `map.fitBounds()`. |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Next.js 16 `ssr: false` Server Component error & React 19 `MapContainer` double-init | Phase 1 (Walking Prototype) | `npm run build` succeeds with `react-leaflet@^5` and zero `Map container is already initialized` errors in dev Strict Mode |
| Broken Leaflet marker icons under Turbopack | Phase 1 (Walking Prototype) | Custom `L.divIcon` markers (or verified local `/public` icons) render cleanly with zero `404` requests in Network tab |
| Tailwind v4 CSS layer clash, dark-mode starter leakage, & glass `z-index` issues | Phase 1 (Walking Prototype) | Tiles render seamlessly; floating glass panels sit cleanly above map panes; OS dark mode keeps light glass UI intact |
| Haversine detour, bidirectional `stop_order`, hub interchanges, & Public-Transport-First guardrails | Phase 1 (Walking Prototype) | Automated/deterministic checks pass for North↔Central pairs, `>1 km` hybrid triggers, and hub walk-time accuracy |
| Hidden-container gray map tiles & GPS timeout/out-of-corridor snapping | Phase 1 (Core) & Phase 3 (Mobile QA) | `ResizeObserver` updates mobile map cleanly; simulated GPS deny/timeout/out-of-bounds trigger clean fallback banners |
| `cacheComponents: true` vs `@supabase/ssr` `cookies()`, `proxy.ts`, & silent empty RLS reads | Phase 2 (Supabase Backend) | Unauthenticated anon queries return seeded stops/routes/route_stops and `next build` passes without `<Suspense>` errors |
| OSM production tile `Referrer-Policy` blocks & Uber/Maps deep-link failures | Phase 3 (Polish & Deploy) | Deployed Vercel HTTPS preview loads OSM tiles without `403` and deep links open target locations accurately on mobile |

---

## Sources

- Installed workspace inspection: `D:/Community_project/package.json` (`next@16.5.0`, `react@19.3.1`, `tailwindcss@4.3.3`), `D:/Community_project/next.config.ts` (`cacheComponents: true`, `partialPrefetching: true`, `turbopack`), `D:/Community_project/src/app/globals.css` (`@import "tailwindcss"`, starter dark-mode media query)
- Bundled Next.js 16.5.0 documentation: `node_modules/next/dist/docs/app/guides/lazy-loading.md`, `cacheComponents.md`, `upgrading/version-16.md` (`proxy.ts`, async `cookies()`, Turbopack default, `<Activity>`)
- `react-leaflet` v5 React 19 compatibility & Strict Mode `MapContainer` initialization behavior (official repo issues & Next.js App Router integration patterns)
- Tailwind CSS v4 native CSS `@layer` cascade & `leaflet.css` Preflight interaction (`img { max-width: 100% }`)
- OpenStreetMap Foundation Tile Usage Policy (HTTPS & HTTP `Referer` / `Referrer-Policy` enforcement)
- Supabase SSR + PostgreSQL RLS documentation (default-deny RLS behavior and Next.js App Router cookie handling)
- Bengaluru transit geography: BMTC Kempegowda Bus Station (Majestic) ↔ Nadaprabhu Kempegowda Metro Station interchange (~400–500 m walk) and Yeshwantpur TTMC ↔ Yeshwantpur Metro Station interchange

---
*Pitfalls research for: Local Public Transportation Information & Route Assistance System (1BCP308)*
*Researched: 2026-12-06*
