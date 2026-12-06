# Requirements: Local Public Transportation Information & Route Assistance System (1BCP308)

**Defined:** 2026-12-06
**Core Value:** Public transport (BMTC Bus & Namma Metro) is always the hero: every journey prioritizes affordable, understandable bus and metro routes with plain-English landmarks, restricting bike-taxis, autos, and cabs strictly to first/last-mile connectors or transparent fair-fare fallbacks.

## v1 Requirements

Requirements for the initial 1BCP308 release across Phases 1–3. Each maps to a roadmap phase.

### Corridor Data & Relational Model

- [ ] **DATA-01**: System defines Supabase-ready relational TypeScript models (`stops`, `routes`, `route_stops`) in `src/types/transit.ts` and seeds 20–25 real North-to-Central Bengaluru corridor stops (Rajanukunte, SVIT Gate, Yelahanka New Town, Yelahanka Old Town, Kogilu Cross, Jakkur, Hebbal / Esteem Mall, Mekhri Circle, Yeshwantpur Metro, Majestic Bus Stand, MG Road Metro, Indiranagar, Manyata Tech Park, Tin Factory, and intermediate stops) with accurate lat/lng coordinates, landmarks, and facility flags (`shelter`, `seating`, `lighting`, `metro_interchange`, `wheelchair_access`) in `src/data/transitData.ts`
- [ ] **DATA-02**: System seeds 10–12 realistic BMTC Bus and Namma Metro routes with directional `route_stops` sequences, travel-time offsets, headway frequency windows, and Bengaluru fare slabs linking the corridor stops
- [ ] **DATA-03**: System abstracts corridor loading behind an async `TransitRepository` interface so Phase 1 local seed and Phase 2 Supabase queries return identical normalized `TransitNetwork` structures

### Journey Entry & Stop Discovery

- [ ] **DISC-01**: User can search and select origin and destination stops/landmarks with autocomplete and swap origin/destination with one tap
- [ ] **DISC-02**: User can tap "Use My Location" to detect GPS coordinates via browser geolocation with graceful manual-entry fallback and an out-of-corridor (`>5 km`) notice when outside North-to-Central Bengaluru
- [ ] **DISC-03**: User can filter and sort route options by `Cheapest`, `Balanced`, or `Fewest Transfers`
- [ ] **DISC-04**: User can select curated newcomer quick-pick corridor presets (e.g., *SVIT Gate → Majestic*, *Yelahanka → Manyata*, *Hebbal → MG Road*) in one tap
- [ ] **DISC-05**: User can view nearby origin and destination stops ranked by Haversine distance (with `1.35x` urban pedestrian detour factor), walking time estimate, available BMTC/Metro route badges, and stop facility/safety icon badges

### Multimodal Routing & Fair-Fare Guardrails

- [ ] **ROUT-01**: Routing engine prioritizes Public Transport First, computing Direct Bus/Metro routes and 1-Transfer Bus↔Bus or Bus↔Metro connections with directional stop slicing and hub interchange walk buffers
- [ ] **ROUT-02**: Routing engine produces `Smart Hybrid` routes (using Rapido, Namma Yatri/Meter Auto, or Uber strictly as first/last-mile connectors) only when a stop is >1 km away or when a connector avoids 2+ messy transfers
- [ ] **ROUT-03**: Routing engine surfaces a `Secondary Fair-Fare Fallback` (Bike-taxi/Auto/Cab with transparent Bengaluru RTA meter baseline `₹36` for 2 km + `₹18/km`) strictly as a collapsed/secondary option when no convenient direct public transit route exists, never outranking viable BMTC/Metro routes
- [ ] **ROUT-04**: User can compare route estimates side-by-side showing total ₹ cost, duration (minutes), transfer count badge, visual mode chain (`Walk → BMTC → Metro`), and estimated savings vs. a direct cab/auto

### Interactive Map & Co-Pilot Guide

- [ ] **GUIDE-01**: User can explore an interactive OpenStreetMap + Leaflet map (`leaflet` and `react-leaflet` loaded via `next/dynamic` with `{ ssr: false }`) showing stops, custom markers, color-coded mode polylines, and automatic viewport fitting/resizing
- [ ] **GUIDE-02**: User can follow a plain-English Co-Pilot stop-by-stop checklist featuring recognizable landmarks, boarding/alighting countdown cues, and hub interchange coaching
- [ ] **GUIDE-03**: User can tap a `"Missed Bus / Stuck?"` reroute helper on any active leg to immediately recalculate the next best public-transit option or fair-fare fallback from their current stop

### Minimalist Light Glassmorphism UI

- [ ] **UIUX-01**: Application enforces a clean, minimalist LIGHT theme with subtle glassmorphism cards (translucent white surfaces, crisp light borders, soft shadows) and zero dark-mode overrides or heavy gradients
- [ ] **UIUX-02**: Layout is mobile-first responsive with a desktop split-screen (planner & Co-Pilot guide on left, interactive Leaflet map on right) and a smooth mobile view toggle

### Supabase PostgreSQL Backend

- [ ] **SUPA-01**: Repository includes PostgreSQL schema (`supabase/schema.sql`) defining `stops`, `routes`, and `route_stops` tables with foreign keys, constraints, and explicit public read-only RLS policies (`FOR SELECT TO anon, authenticated USING (true)`)
- [ ] **SUPA-02**: Repository includes idempotent seed SQL (`supabase/seed.sql`) populating the North-to-Central Bengaluru corridor matching `src/data/transitData.ts` 1:1
- [ ] **SUPA-03**: Application reads live Supabase data via a cookie-less `@supabase/supabase-js` client compatible with Next.js 16 `cacheComponents: true` (`'use cache'` / `revalidate`) with automatic fallback to local seed data if environment variables are missing or unreachable

### Polish, Deep Links & Deployment

- [ ] **DEPL-01**: User can open one-tap external deep links (Google Maps walking directions and scoped Uber handoff with exact `lat,lng` coordinates) strictly from eligible walking, first/last-mile connector, or secondary fallback legs
- [ ] **DEPL-02**: Application passes mobile (`375px`) and desktop (`1280px`) responsive QA checks and includes Vercel production readiness (`Referrer-Policy: strict-origin-when-cross-origin` for OpenStreetMap tiles, environment setup, and clean `next build`)

## v2 Requirements

Deferred to future milestones beyond the current 1BCP308 release. Tracked for extensibility.

### Multi-Corridor & Operations

- **CORR-01**: Seed additional Bengaluru corridors (East: Whitefield/KR Puram, South: Electronic City/Silk Board) into the shared Supabase schema
- **CORR-02**: Automated static BMTC GTFS importer that refreshes schedules without overwriting curated plain-English landmark metadata
- **CORR-03**: Community form to report broken stop lighting/shelters or suggest clearer stop landmarks

## Out of Scope

Explicitly excluded to preserve 1BCP308 guardrails and corridor focus.

| Feature | Reason |
|---------|--------|
| Ride-hailing-first hero cards | Violates Public Transport First guardrail (SDG 11 & SDG 9); Rapido/Namma Yatri/Uber must only serve as >1 km / anti-2-transfer connectors or secondary fallbacks |
| Live bus GPS / real-time GTFS telemetry | High failure rate from GPS dropouts outside a curated corridor; deterministic headway windows + `"Missed Bus / Stuck?"` rerouter are more trustworthy |
| In-app ticket booking, UPI wallet, or KYC login | Introduces auth/payment friction that blocks zero-login newcomer trip lookups |
| City-wide uncurated 3,000+ stop dump | Loses high-trust plain-English landmarks, facility flags, and hub coaching |
| Dark mode or heavy neon gradients | Violates `BRIEF.md` minimalist light theme requirement and reduces outdoor sunlight legibility |
| AR camera wayfinding | Unnecessary battery/permission friction and unsafe near traffic |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| DATA-01 | Pending | Pending |
| DATA-02 | Pending | Pending |
| DATA-03 | Pending | Pending |
| DISC-01 | Pending | Pending |
| DISC-02 | Pending | Pending |
| DISC-03 | Pending | Pending |
| DISC-04 | Pending | Pending |
| DISC-05 | Pending | Pending |
| ROUT-01 | Pending | Pending |
| ROUT-02 | Pending | Pending |
| ROUT-03 | Pending | Pending |
| ROUT-04 | Pending | Pending |
| GUIDE-01 | Pending | Pending |
| GUIDE-02 | Pending | Pending |
| GUIDE-03 | Pending | Pending |
| UIUX-01 | Pending | Pending |
| UIUX-02 | Pending | Pending |
| SUPA-01 | Pending | Pending |
| SUPA-02 | Pending | Pending |
| SUPA-03 | Pending | Pending |
| DEPL-01 | Pending | Pending |
| DEPL-02 | Pending | Pending |

**Coverage:**
- v1 requirements: 22 total
- Mapped to phases: 0
- Unmapped: 22

---
*Requirements defined: 2026-12-06*
*Last updated: 2026-12-06 after initial definition*
