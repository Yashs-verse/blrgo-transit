# Feature Research

**Domain:** Commuter-First Multimodal Public Transit Information & Route Assistance Web App (North-to-Central Bengaluru Corridor — 1BCP308)
**Researched:** 2026-12-06
**Confidence:** MEDIUM (Competitor benchmarks and Bengaluru fare/corridor realities verified via web search; local requirements grounded in `BRIEF.md` and `PROJECT.md`)

## Feature Landscape

Every feature below is mapped to the **5-step commuter flow** and filtered through the **Public Transport First** guardrail: BMTC Bus and Namma Metro are always the primary hero routes, while Rapido, Namma Yatri/Meter Auto, and Uber appear strictly as >1 km / anti-2-transfer first/last-mile connectors or transparent fair-fare fallbacks.

### Table Stakes (Users Expect These)

Features commuters assume exist in any public transit planner. Missing these causes newcomers to abandon the app immediately for Google Maps or Tummoc.

| Step | Feature | Why Expected | Complexity | Notes |
|------|---------|--------------|------------|-------|
| **1. Enter Journey** | **Origin & Destination Autocomplete + Swap** | Commuters expect fast searchable stop/hub selection and one-tap origin↔destination reversal for return trips. | LOW | Search across curated 20–25 North-to-Central Bengaluru stop names, aliases (e.g., *Kempegowda Bus Station* ↔ *Majestic*), and landmarks. |
| **1. Enter Journey** | **GPS "Use My Location" Origin Detection** | Newcomers standing on an unfamiliar arterial road (e.g., Kogilu Cross, Esteem Mall) often do not know the nearest stop's name. | LOW | Browser Geolocation API with graceful manual-entry fallback if permission is denied or outside the corridor. |
| **1. Enter Journey** | **Route Priority Filter (`Cheapest`, `Balanced`, `Fewest Transfers`)** | Daily budget commuters optimize for ₹ cost, office commuters for time/comfort balance, and newcomers for zero/low transfers. | LOW | Deterministic scoring weights over candidate itineraries; default to `Balanced` with instant re-sort. |
| **2. Discover Nearby Stops** | **Nearest Stops with Haversine Distance & Walk Time** | Users need to know how far a stop actually is before committing to walk in Bengaluru heat, rain, or broken footpaths. | LOW | Compute Haversine distance (`km`/`m`) + realistic walk time (~4.5 km/h urban pace, ~13 min/km); surface top 3–5 nearest origin & destination stops. |
| **2. Discover Nearby Stops** | **Available Routes Badge List per Stop** | Commuters standing at a bus bay (e.g., Hebbal, Mekhri Circle) expect to see which BMTC bus numbers and Metro lines serve that stop. | LOW | Group badges by mode (`BMTC Ordinary`, `BMTC Vajra AC`, `Namma Metro`) with clear direction/terminus hints. |
| **3. View Routes & Connections** | **Direct Bus & Direct Metro Route Discovery** | Finding single-seat rides (e.g., 285/KIA-9 along NH-44 from Yelahanka to Majestic, or Green/Purple Metro legs) is the baseline expectation. | MEDIUM | Graph/relational lookup over `route_stops` matching ordered origin→destination stop pairs on the same route. |
| **3. View Routes & Connections** | **1-Transfer Bus↔Bus & Bus↔Metro Routing** | Most North-to-Central corridor trips (e.g., SVIT Gate → Indiranagar or Rajanukunte → MG Road) require a hub transfer at Hebbal, Yeshwantpur, or Majestic. | MEDIUM | Single-interchange join across shared transfer hubs; enforce realistic transfer buffer time (e.g., 5–10 min). |
| **4. Compare Travel Estimates** | **Total Cost (₹), Duration (min), & Transfer Count** | Commuters decide between Bus, Metro, and Hybrid based on upfront ₹ fare and realistic door-to-door travel minutes. | LOW | Sum segment fares using realistic Bengaluru tariffs (BMTC Ordinary ₹10–₹45, AC Vajra ₹20–₹90, Metro ₹11–₹95) and show transfer count badges (`Direct`, `1 Transfer`). |
| **5. Plan Trip / Co-Pilot Guide** | **Interactive Corridor Map with Route & Stop Pins** | Spatial confirmation builds confidence; commuters want to see where stops sit along the route before boarding. | MEDIUM | OpenStreetMap + Leaflet (`next/dynamic` with `{ ssr: false }`) displaying origin, destination, transfer hubs, and color-coded mode polylines. |
| **5. Plan Trip / Co-Pilot Guide** | **Step-by-Step Leg Checklist** | Once a route is chosen, users expect sequential instructions (Walk → Board Route X → Alight at Y → Transfer/Arrive). | LOW | Expandable/checkable step cards synchronized with map selection on desktop split-screen and mobile stacked view. |

### Differentiators (Competitive Advantage)

Features tailored specifically to newcomers and budget-conscious Bengaluru commuters that generic maps (Google Maps) and complex aggregators (Tummoc) do poorly or hide behind clutter.

| Step | Feature | Value Proposition | Complexity | Notes |
|------|---------|-------------------|------------|-------|
| **1. Enter Journey** | **Corridor Quick-Pick Presets ("Newcomer Shortcuts")** | Newcomers don't know hub names; one-tap popular corridor presets (e.g., *SVIT Gate → Majestic*, *Yelahanka → Manyata*, *Hebbal → MG Road*) provide instant zero-typing onboarding. | LOW | Curated 4–6 chip buttons in Step 1 that populate Origin/Destination and run search immediately. |
| **2. Discover Nearby Stops** | **Stop Facility & Safety Badges** | Bengaluru commuters—especially students, women, and evening riders—care about whether a stop has shelter, seating, street lighting, metro interchange, or wheelchair access. | LOW | Render crisp Lucide icon badges from stop metadata (`shelter`, `seating`, `lighting`, `metro_interchange`, `wheelchair_access`). |
| **2. Discover Nearby Stops** | **>1 km Last-Mile Connector Prompt** | Walking >1 km along NH-44 flyovers or encroached footpaths is unsafe/unpleasant; proactively flagging when a first/last-mile connector makes sense protects comfort without abandoning public transit. | LOW | Triggered strictly when nearest viable stop is >1 km away; keeps the trunk journey BMTC/Metro. |
| **3. View Routes & Connections** | **Tiered Classification (`Direct` → `1-Transfer` → `Smart Hybrid` → `Fair-Fare Fallback`)** | Visually enforces Public Transport First: bus/metro heroes sit at the top; `Smart Hybrid` only triggers to replace a >1 km walk or 2+ messy transfers; `Secondary Fair-Fare Fallback` appears collapsed/secondary only when no convenient public transit exists. | MEDIUM | Explicit tier badges and visual separation so ride-hailing never visually outranks BMTC or Namma Metro. |
| **3. View Routes & Connections** | **Plain-English Interchange Coaching** | Google Maps says "Transfer at Hebbal"; newcomers don't know *which side of the flyover* or *which bay* to walk to. Plain-English transfer notes remove boarding anxiety. | LOW | Stored per route-stop / hub pair (e.g., *"Cross under Hebbal Flyover toward Esteem Mall bus bay"* or *"Follow Green-to-Purple interchange signs inside Majestic Metro"*). |
| **4. Compare Travel Estimates** | **Visual Mode Chain & Savings Comparison Badge** | A compact pill chain (`Walk 4m → BMTC 285 → Metro Purple`) plus a clear *"Saves ₹180 vs direct cab"* or *"Fair Meter Auto est. ₹36–₹54"* prevents Bengaluru auto/cab overcharging traps. | LOW | Compute benchmark direct-auto/cab reference cost (RTA meter: ₹36 first 2 km + ₹18/km) solely as a savings & fair-fare transparency indicator. |
| **5. Plan Trip / Co-Pilot Guide** | **Landmark-Anchored Plain-English Stop-by-Stop Co-Pilot** | BMTC buses rarely announce stops clearly in English; showing recognizable visual landmarks (*"Get ready to alight after Esteem Mall skywalk"* / *"Opposite Manyata Gate 2"*) stops newcomers from missing stops. | LOW | Surface curated `landmarks` + "2 stops before alighting" countdown cues inside Step 5 checklist. |
| **5. Plan Trip / Co-Pilot Guide** | **"Missed Bus / Stuck?" One-Tap Reroute Helper** | Anxiety peaks when a bus passes full or a commuter misses a transfer at Hebbal/Mekhri Circle. One tap from the current leg recalculates the next best public-transit option or fair-fare fallback from that exact stop. | MEDIUM | Re-runs routing engine using the current/missed stop as the new origin and highlights alternative bus frequency or fallback connector. |
| **5. Plan Trip / Co-Pilot Guide** | **One-Tap External Deep Links (Google Maps Walk / Uber Fallback)** | For the final walking leg or an authorized fallback/last-mile leg, launching Google Maps walking directions or pre-filled Uber coordinates saves manual re-typing. | LOW | Phase 3 polish: `https://www.google.com/maps/dir/...` and Uber universal link with `pickup`/`dropoff` lat/lng—strictly scoped to last-mile/fallback legs. |

### Anti-Features (Commonly Requested, Often Problematic)

Features that appear attractive on paper or in commercial aggregators but violate the 1BCP308 guardrails, destroy UI clarity, or introduce fragile complexity.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Ride-Hailing-First Hero Cards ("Fastest: Rapido / Uber Direct")** | Commercial apps monetize direct cab/bike-taxi referrals by putting them at the top of search results. | Directly violates **Public Transport First** (SDG 11 & SDG 9) and trains newcomers to skip affordable ₹15–₹45 buses/metro for expensive road-congesting rides. | Always rank Direct/1-Transfer BMTC & Metro first; restrict Rapido/Namma Yatri/Uber strictly to >1 km / anti-2-transfer `Smart Hybrid` legs or collapsed `Fair-Fare Fallback`. |
| **Live Bus GPS / Crowdsourced Real-Time GTFS Ingestion** | Commuters love seeing moving bus icons on a map. | Official real-time feeds suffer from GPS dropouts, stale pings, and heavy backend polling overhead outside a curated 20–25 stop corridor; broken live ETAs destroy trust faster than honest scheduled/frequency ranges. | Show reliable deterministic travel time estimates + typical headway/frequency windows (e.g., *"Every 10–15 min"*) backed by curated corridor data and the *"Missed Bus?"* reroute helper. |
| **In-App Ticket Booking, UPI Wallet & KYC Auth** | Tummoc and Namma Yatri bundle digital passes and payments. | Turns a focused route-assistance tool into a regulated fintech/payment gateway with login walls that block quick anonymous commuter lookups. | Zero-login instant trip planning; display exact transparent ₹ cash/UPI/NCMC card fare estimates and official pass/QR tips without paywalls. |
| **City-Wide Uncurated 3,000+ Stop Dump** | Appears "complete" across all of Bengaluru. | Overwhelms the routing engine and loses the high-trust plain-English landmarks, facility flags, and interchange coaching that make the North-to-Central corridor usable for newcomers. | Depth over breadth: 20–25 meticulously verified corridor stops and 10–12 realistic routes in Phase 1/2, architected cleanly in Supabase so new corridors can be seeded later. |
| **Surge-Pricing / Ride-Hailing Aggregator Bidding UI** | Users want live quotes from Uber/Ola/Rapido/Namma Yatri APIs. | Requires commercial partner API keys, creates rate-limit failures, and shifts visual focus toward haggling with ride-hail apps. | Show deterministic **Fair-Fare Reference Ranges** (official RTA meter ₹36 base + ₹18/km; bike-taxi/cab typical bands) + Phase 3 one-tap deep link only when a connector/fallback is warranted. |
| **Dark Mode / Heavy Neon Gradient Dashboards** | Popular in generic portfolio templates. | Violates `BRIEF.md` UI rules and reduces outdoor sunlight readability at sunny Bengaluru bus stops. | Strict **Minimalist Light Glassmorphism** (translucent white surfaces, crisp light borders, soft shadows, high-contrast mode badges). |
| **Turn-by-Turn AR Camera Wayfinder** | Moovit markets AR stop finding. | High battery drain, WebRTC/camera permission friction in mobile browsers, and unsafe distraction near Bengaluru traffic. | High-contrast Leaflet map + plain-English landmark instructions (*"Cross via skywalk beside Esteem Mall"*). |

## Feature Dependencies

```
[Curated Corridor Schema (stops, routes, route_stops)]
    ├──requires──> [Step 2: Nearby Stops (Haversine + Facilities + Routes)]
    ├──requires──> [Step 3: Multimodal Routing Engine (Direct / 1-Transfer / Smart Hybrid / Fallback)]
    └──requires──> [Step 5: Interactive Leaflet Map (Pins + Polylines)]

[Step 1: Origin/Dest Entry + GPS + Priority Filter]
    └──requires──> [Step 2: Nearby Stops]
                       └──requires──> [Step 3: View Routes & Connections]
                                          └──requires──> [Step 4: Compare Travel Estimates]
                                                             └──requires──> [Step 5: Co-Pilot Guide + Map]

[Step 3: Routing Engine] ──requires──> [Step 5: "Missed Bus / Stuck?" Reroute Helper]
[Step 2: Facility Badges + Landmarks] ──enhances──> [Step 5: Landmark-Anchored Co-Pilot Checklist]
[Step 4: Fair-Fare Reference Calculator] ──enhances──> [Step 3: Smart Hybrid & Fallback Cards]
[Step 5: Deep Links (Google Maps / Uber)] ──requires──> [Step 3: Last-Mile / Fallback Leg Classification]

[Ride-Hailing-First Hero Ranking] ──conflicts──> [Public Transport First Guardrail]
```

### Dependency Notes

- **Curated Corridor Data unlocks everything:** Every step—from Step 1 autocomplete and Step 2 Haversine discovery to Step 3 graph routing and Step 5 landmark checklists—depends on clean relational modeling of `stops`, `routes`, and `route_stops` (`src/data/transitData.ts` in Phase 1, mirrored 1:1 in Supabase PostgreSQL in Phase 2).
- **Step 2 feeds Step 3:** Determining whether a commuter gets a `Direct` walk-to-bus route or a `Smart Hybrid` (>1 km connector) depends directly on Step 2's Haversine distance from the user's origin/destination to candidate stops.
- **"Missed Bus / Stuck?" reuses Step 3:** Rather than building a separate routing algorithm, Step 5's reroute helper simply invokes the Step 3 routing engine with `currentStopId` as the new origin and excludes or deprioritizes the missed route.
- **Deep Links depend on Leg Classification:** Phase 3 deep links (Uber / Google Maps) must only attach to explicit walking, first/last-mile, or fallback legs generated by Step 3—never as a blanket button competing with BMTC/Metro cards.
- **Public Transport First conflicts with Ride-Hailing Hero Ranking:** Any sorting or UI placement that promotes paid cabs/autos above viable Direct or 1-Transfer BMTC/Metro routes violates the core product guardrail.

## MVP Definition

Aligned directly with the 3 planned phases in `BRIEF.md` and `PROJECT.md`.

### Launch With (v1 — Phase 1: Walking Prototype)

Minimum viable product proving the full 5-step flow locally with zero backend friction:

- [ ] **Relational Corridor Seed (`src/data/transitData.ts`)** — 20–25 North-to-Central Bengaluru stops with coordinates, landmarks, and facility flags + 10–12 BMTC/Metro routes.
- [ ] **Step 1: Enter Journey** — Origin/Destination search + Swap + GPS "Use My Location" + Quick-Pick presets + `Cheapest` / `Balanced` / `Fewest Transfers` filter.
- [ ] **Step 2: Discover Nearby Stops** — Haversine distance, walk time, available route badges, facility icon badges, and >1 km connector indicator.
- [ ] **Step 3: View Routes & Connections** — Deterministic multi-modal routing engine classifying `Direct`, `1-Transfer`, `Smart Hybrid` (>1 km or avoiding 2+ transfers), and `Secondary Fair-Fare Fallback`.
- [ ] **Step 4: Compare Travel Estimates** — Total ₹ cost, duration, transfer badge, visual mode chain, and savings/fair-fare comparison badge.
- [ ] **Step 5: Plan Trip / Co-Pilot Guide** — `next/dynamic` (`ssr: false`) Leaflet map in desktop split-screen / mobile stacked view + landmark-anchored stop-by-stop checklist + "Missed Bus / Stuck?" reroute helper.
- [ ] **Minimalist Light Glassmorphism UI** — Responsive mobile-first layout obeying the light theme guardrail.

### Add After Validation (v1.x — Phase 2 & Phase 3)

Features to wire once the Phase 1 prototype validates the 5-step UX:

- [ ] **Supabase PostgreSQL Migration (Phase 2)** — `stops`, `routes`, `route_stops` tables, SQL seed script, and live Supabase query layer with fallback resilience.
- [ ] **One-Tap Deep Links (Phase 3)** — Google Maps walking directions & scoped Uber/Namma Yatri fallback/connector handoff links with exact coordinates.
- [ ] **Mobile QA & Vercel Production Polish (Phase 3)** — Touch-target audit, GPS permission error states, and corridor edge-case messaging ("Outside North–Central corridor?").

### Future Consideration (v2+ — Post-1BCP308)

Features explicitly deferred beyond the current academic milestone:

- [ ] **Additional Bengaluru Corridors** — East (Whitefield/KR Puram) and South (Electronic City/Silk Board) corridor packs seeded into the same Supabase schema.
- [ ] **BMTC Static GTFS Importer** — Scripted ingestion pipeline to update curated routes/timings from official BMTC open GTFS dumps without breaking landmark metadata.
- [ ] **Community Landmark & Stop Facility Reporting** — Lightweight form for commuters to flag broken lighting/shelters or suggest clearer stop landmarks.

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Relational Corridor Data (`stops`, `routes`, `route_stops`) | HIGH | MEDIUM | P1 |
| Step 1: Journey Input, GPS & 3-Way Priority Filter | HIGH | LOW | P1 |
| Step 2: Haversine Nearby Stops, Walk Time & Facility Badges | HIGH | LOW | P1 |
| Step 3: Tiered Multi-Modal Engine (Public Transit First) | HIGH | HIGH | P1 |
| Step 4: Cost (₹), Time, Transfers & Mode Chain Cards | HIGH | LOW | P1 |
| Step 5: Interactive Leaflet Map (`ssr: false`) + Split-Screen | HIGH | MEDIUM | P1 |
| Step 5: Plain-English Landmark Checklist + "Missed Bus?" Reroute | HIGH | MEDIUM | P1 |
| Step 1: Newcomer Quick-Pick Corridor Presets | MEDIUM | LOW | P2 |
| Step 4: Fair-Fare Auto Reference & Savings vs Cab Badge | HIGH | LOW | P2 |
| Phase 2: Live Supabase Schema & Seed Integration | HIGH | MEDIUM | P2 |
| Phase 3: One-Tap Last-Mile / Fallback Deep Links | MEDIUM | LOW | P3 |
| v2+: Multi-Corridor Expansion & GTFS Sync | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for Phase 1 launch
- P2: High-value differentiator / Phase 2 core
- P3: Phase 3 polish or v2+ future consideration

## Competitor Feature Analysis

| Feature | Google Maps | Tummoc / Namma BMTC | Citymapper / Moovit | Our Approach (1BCP308) |
|---------|-------------|---------------------|---------------------|------------------------|
| **Public Transport First Guardrail** | Often surfaces cab/auto or multi-bus loops without clear newcomer hierarchy | Multimodal, though heavily promotes partner auto/cab/pass upsells | Strong transit-first ranking in supported global cities | **Strict enforcement:** Direct & 1-Transfer BMTC/Metro always hero; Rapido/Auto/Uber strictly >1 km connector or collapsed fallback |
| **Stop Facility & Safety Context** | Minimal (rarely shows shelter/lighting/seating for bus stops) | Stop names & route lists only | Basic wheelchair accessibility on major stations | **First-class metadata:** Shelter, seating, lighting, metro interchange, and wheelchair badges per stop |
| **Plain-English Landmarks & Transfer Coaching** | Generic street/junction names (confusing near flyovers like Hebbal/Mekhri) | Raw stop codes/names without plain-English landmark cues | Exit/carriage guidance in Metro systems (weak on Indian bus bays) | **Built for newcomers:** Every stop and hub transfer includes recognizable landmarks & crossing tips |
| **Last-Mile Fair-Fare Transparency** | Shows approximate third-party ride times; weak on RTA auto meter baselines | Integrates partner ride quotes (requires app/login flows) | Links out to partner taxi/micromobility apps | **Upfront fair-fare math:** Displays official Bengaluru meter baseline (₹36/2 km + ₹18/km) & savings vs cab so newcomers aren't overcharged |
| **Missed Bus / Stuck Recovery** | Forces user to restart route search from scratch | Manual re-search | Live next-departure refresh (requires real-time feed) | **One-tap Co-Pilot reroute:** Recalculates from the current/missed stop with alternative bus routes or fair fallback |
| **Friction & Theme** | Ad-heavy, map-cluttered, login/location tracking | Account/OTP required for full utility; cluttered home screen | Ad-supported free tier (Moovit) | **Zero-login, minimalist light glassmorphism:** Instant 5-step flow with desktop split-screen Leaflet map |

## Sources

- Project & Academic Guardrails: `BRIEF.md` and `.planning/PROJECT.md` (1BCP308 — UN SDG 11 & SDG 9 alignment)
- Bengaluru Transit Apps & Ecosystem: Tummoc & Namma BMTC multimodal/GTFS features (The Hindu, South First, Tummoc product documentation)
- Bengaluru Commuter Pain Points & Tariffs: BMTC Ordinary (₹10–₹45) & Vajra AC (₹20–₹90) fare revisions, Namma Metro distance slabs (₹11–₹95), Bengaluru RTA Auto Meter rates (₹36 for 2 km + ₹18/km, 1.5x night surcharge), and North Bengaluru corridor routes (285, 401, KIA-8/9 via Hebbal, Yelahanka, Manyata, Majestic)
- Co-Pilot Navigation UX Patterns: Citymapper & Moovit multimodal filtering, step-by-step guidance, and transfer/exit coaching benchmarks

---
*Feature research for: Local Public Transportation Information & Route Assistance System (1BCP308)*
*Researched: 2026-12-06*
