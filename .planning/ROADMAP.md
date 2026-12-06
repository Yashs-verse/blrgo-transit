# Roadmap: Local Public Transportation Information & Route Assistance System (1BCP308)

## Overview

Deliver a commuter-first, zero-login multimodal transit assistant for the North-to-Central Bengaluru corridor across three coarse phases: first building a complete interactive local prototype with relational corridor data, Public-Transport-First routing, an OpenStreetMap + Leaflet split-screen map, and a plain-English Co-Pilot guide in a minimalist light glassmorphism UI; next migrating corridor persistence to Supabase PostgreSQL with Next.js 16 compatible caching and automatic local fallback; and finally adding scoped external deep links, responsive QA across mobile and desktop viewports, and Vercel production hardening.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Walking Prototype** - Relational corridor data, Public-Transport-First routing engine, Leaflet map, Co-Pilot guide, and minimalist light glassmorphism 5-step UI
- [ ] **Phase 2: Supabase Backend** - PostgreSQL schema, idempotent corridor seed SQL, RLS policies, and cached cookie-less Supabase repository with local fallback
- [ ] **Phase 3: Polish & Deploy** - Scoped Google Maps/Uber deep links, mobile/desktop responsive QA, and Vercel production deployment readiness

## Phase Details

### Phase 1: Walking Prototype
**Goal:** Commuters can complete the full 5-step North-to-Central Bengaluru transit journey locally—discovering nearby stops, comparing Public-Transport-First multimodal routes, and following an interactive Leaflet map and plain-English Co-Pilot guide in a minimalist light glassmorphism interface.
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** DATA-01, DATA-02, DATA-03, DISC-01, DISC-02, DISC-03, DISC-04, DISC-05, ROUT-01, ROUT-02, ROUT-03, ROUT-04, GUIDE-01, GUIDE-02, GUIDE-03, UIUX-01, UIUX-02
**Success Criteria** (what must be TRUE):
  1. User can search and swap origin/destination stops, pick newcomer corridor presets, or tap "Use My Location" (with graceful manual fallback and `>5 km` out-of-corridor notice), and view nearby stops ranked by `1.35x` Haversine walking time, BMTC/Metro route badges, and facility icons.
  2. User can filter routes by `Cheapest`, `Balanced`, or `Fewest Transfers` and compare total ₹ fare, duration, transfer badge, visual mode chain, and savings vs. cab across strictly tiered options—Direct Bus/Metro and 1-Transfer Bus↔Metro always outranking `Smart Hybrid` (`>1 km` / anti-2-transfer connectors) and a collapsed `Secondary Fair-Fare Fallback` using the Bengaluru RTA meter baseline.
  3. User can explore an interactive OpenStreetMap + Leaflet map (loaded client-side via `next/dynamic` with `{ ssr: false }`) showing custom stop markers and color-coded mode polylines alongside a plain-English Co-Pilot checklist with landmarks, boarding/alighting cues, hub interchange coaching, and a `"Missed Bus / Stuck?"` reroute helper.
  4. Application enforces a clean minimalist light glassmorphism UI with zero dark-mode leakage, providing a desktop split-screen (planner & guide left, map right) and a smooth mobile view toggle.
**Plans:** TBD
**UI hint:** yes

### Phase 2: Supabase Backend
**Goal:** The corridor dataset is persisted in Supabase PostgreSQL with explicit public read-only security and served seamlessly to the Next.js 16 application with automatic local fallback.
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** SUPA-01, SUPA-02, SUPA-03
**Success Criteria** (what must be TRUE):
  1. Repository provides `supabase/schema.sql` and idempotent `supabase/seed.sql` defining `stops`, `routes`, and `route_stops` with relational integrity and `anon` read-only RLS policies matching `src/data/transitData.ts` 1:1.
  2. Application loads live corridor data via a cookie-less `@supabase/supabase-js` client compatible with Next.js 16 `cacheComponents: true`, allowing unauthenticated commuters to query routes without login.
  3. Removing or invalidating Supabase environment variables gracefully falls back to the local seed repository with zero crashes or UI regression during `next build` and runtime.
**Plans:** TBD

### Phase 3: Polish & Deploy
**Goal:** Commuters can launch scoped navigation handoffs from eligible trip legs and rely on a responsive, production-hardened Vercel deployment across mobile and desktop viewports.
**Mode:** mvp
**Depends on:** Phase 2
**Requirements:** DEPL-01, DEPL-02
**Success Criteria** (what must be TRUE):
  1. User can open one-tap Google Maps walking or Uber deep links pre-filled with exact `lat,lng` coordinates strictly from eligible walking, first/last-mile connector, or secondary fallback legs without exposing ride-hailing on primary transit legs.
  2. Application passes responsive layout and map-visibility checks at both mobile (`375px`) and desktop (`1280px`) viewports with crisp light glassmorphism rendering.
  3. Production `next build` and Vercel configuration succeed cleanly, including `Referrer-Policy: strict-origin-when-cross-origin` so OpenStreetMap tiles load reliably over HTTPS.
**Plans:** TBD
**UI hint:** yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Walking Prototype | 0/TBD | Not started | - |
| 2. Supabase Backend | 0/TBD | Not started | - |
| 3. Polish & Deploy | 0/TBD | Not started | - |
