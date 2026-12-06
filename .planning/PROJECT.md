# Local Public Transportation Information & Route Assistance System (1BCP308)

## What This Is

A commuter-first public transit web application helping commuters—especially newcomers unfamiliar with Bengaluru—navigate the North-to-Central Bengaluru corridor easily, affordably, and stress-free without confusion over BMTC bus numbers, transfer points, or fair local fares. Built with Next.js (App Router), React, TypeScript, Tailwind CSS, OpenStreetMap + Leaflet, and Supabase (PostgreSQL), it guides users through a 5-step journey flow from stop discovery to an interactive turn-by-turn Co-Pilot guide.

## Core Value

Public transport (BMTC Bus & Namma Metro) is always the hero: every journey prioritizes affordable, understandable bus and metro routes with plain-English landmarks, restricting bike-taxis, autos, and cabs strictly to first/last-mile connectors or transparent fair-fare fallbacks.

## Requirements

### Validated

- ✓ Next.js 16 (App Router, TypeScript, Tailwind CSS, ESLint, `src/` directory) and Git repository initialized (`5e62ead`)

### Active

- [ ] **Step 1 — Enter Journey**: Origin and destination selection with GPS "Use My Location" support and route priority filter (`Cheapest`, `Balanced`, `Fewest Transfers`)
- [ ] **Step 2 — Discover Nearby Stops**: Haversine distance calculation, walking time estimate, available BMTC/Metro routes per stop, and stop facility badges (shelter, seating, lighting, metro interchange, wheelchair access)
- [ ] **Step 3 — View Routes & Connections**: Multi-modal routing engine classifying Direct Bus/Metro, 1-Transfer Bus/Metro, Smart Hybrid (with First/Last-Mile connector when stop >1 km away or avoiding 2+ transfers), and Secondary Fair-Fare Fallback (when no convenient direct bus exists)
- [ ] **Step 4 — Compare Travel Estimates**: Clear comparison of total ₹ cost, duration, transfer badge, and visual mode chain across route options
- [ ] **Step 5 — Plan Trip / Co-Pilot Guide**: Interactive OpenStreetMap + Leaflet map (`next/dynamic` with `{ ssr: false }`) alongside a plain-English stop-by-stop checklist with landmarks and a "Missed Bus / Stuck?" reroute helper
- [ ] **Curated Bengaluru Transit Corridor**: 20–25 real North-to-Central Bengaluru stops with accurate coordinates, landmarks, and facility flags (including Rajanukunte, SVIT Gate, Yelahanka New Town, Yelahanka Old Town, Kogilu Cross, Jakkur, Hebbal / Esteem Mall, Mekhri Circle, Yeshwantpur Metro, Majestic Bus Stand, MG Road Metro, Indiranagar, Manyata Tech Park, Tin Factory) linked by 10–12 realistic BMTC Bus + Namma Metro routes
- [ ] **Relational Data & Supabase Migration**: Phase 1 Supabase-ready relational TypeScript data (`stops`, `routes`, `route_stops`) in `src/data/transitData.ts`; Phase 2 PostgreSQL schema, seed SQL, and live Supabase client integration
- [ ] **Minimalist Light Glassmorphism UI**: Clean light theme with translucent white surfaces, crisp light borders, soft shadows (no dark theme or heavy gradients), mobile-first layout, and desktop split-screen (planner & guide left, interactive Leaflet map right)
- [ ] **Polish & Deployment**: One-tap deep links (Uber / Google Maps), mobile QA, and Vercel deployment readiness

### Out of Scope

- Ride-hailing as primary hero routes — violates Public Transport First guardrail (SDG 11 & SDG 9 alignment); Rapido, Namma Yatri/Meter Auto, and Uber appear only as first/last-mile connectors (>1 km or avoiding 2+ transfers) or secondary fair-fare fallbacks
- Dark theme or heavy gradients — UI rules mandate a clean, minimalist light theme with subtle glassmorphism cards
- City-wide live GTFS / real-time bus GPS ingestion — scope is fixed to the curated North-to-Central Bengaluru corridor (20–25 stops, 10–12 routes) with reliable deterministic/Supabase-backed routing

## Context

- **Academic Alignment (1BCP308)**: Aligned with UN SDG 11 (Sustainable Cities and Communities) and SDG 9 (Industry, Innovation and Infrastructure).
- **Target Persona**: Newcomers and daily commuters unfamiliar with local BMTC route numbers, stop names, transfer hubs, and fair local meter/auto/bike-taxi pricing.
- **Planned Phasing (from `BRIEF.md`)**:
  - **Phase 1 (Walking Prototype)**: Full interactive local prototype with curated relational data (`src/data/transitData.ts`), multi-modal routing engine, Leaflet map, and Co-Pilot step guide.
  - **Phase 2 (Supabase Backend)**: PostgreSQL schema (`stops`, `routes`, `route_stops`), seed SQL, and live Supabase client integration.
  - **Phase 3 (Polish & Deploy)**: One-tap deep links (Uber/Maps), mobile QA, and Vercel deployment readiness.

## Constraints

- **Tech Stack**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons; Mapping via OpenStreetMap + Leaflet (`leaflet`, `react-leaflet`) MUST load via `next/dynamic` with `{ ssr: false }`.
- **Database Architecture**: Relational tables (`stops`, `routes`, `route_stops`) modeled identically in TypeScript (`src/data/transitData.ts`) in Phase 1 and PostgreSQL/Supabase in Phase 2.
- **Strict Scope Guardrails**: Public Transport First (BMTC Bus & Namma Metro always primary); Rapido, Namma Yatri/Meter Auto, and Uber strictly restricted to First/Last-Mile Connectors (>1 km or avoiding 2+ messy transfers) or Secondary Fair-Fare Fallbacks.
- **UI/Design**: Clean minimalist light theme with subtle glassmorphism; mobile-first responsive with desktop split-screen.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Next.js 16 App Router + TypeScript + Tailwind v4 (`src/` layout) | Modern React/SSR foundation with Vercel deployment compatibility | ✓ Good |
| Relational TypeScript seed (`stops`, `routes`, `route_stops`) before live DB | Enables immediate interactive Phase 1 prototype while keeping Phase 2 Supabase schema 1:1 | — Pending |
| OpenStreetMap + Leaflet loaded via `next/dynamic` (`ssr: false`) | Avoids SSR `window` errors and provides free, zero-API-key interactive mapping | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-06 after initialization*
