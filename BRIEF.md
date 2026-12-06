# Local Public Transportation Information & Route Assistance System (1BCP308)

## Mission
Help commuters—especially newcomers unfamiliar with a city—navigate local public transport easily, cheaply, and stress-free without confusion over bus numbers, transfers, or fair local fares.

## Strict Scope Guardrails (Academic Alignment: SDG 11 & SDG 9)
1. Public Transport First: Bus (BMTC) and Metro (Namma Metro) are always the primary hero routes on the map and in search results.
2. Last-Mile & Fallback Only: Bike-taxi (Rapido), Auto (Namma Yatri/Meter), and Cab (Uber) appear ONLY as First/Last-Mile Connectors (when a stop is >1 km away or avoids 2+ messy transfers) OR as a Secondary Fair-Fare Fallback when no convenient direct bus exists.
3. 5-Step Commuter Flow:
   - Enter Journey (Origin + Destination + GPS "Use My Location" + Cheapest / Balanced / Fewest Transfers filter)
   - Discover Nearby Stops (Haversine distance, walking time, available routes, stop facilities)
   - View Routes & Connections (Direct Bus/Metro, 1-Transfer Bus/Metro, Smart Hybrid, Secondary Fallback)
   - Compare Travel Estimates (Total ₹ cost, duration, transfer badge, visual mode chain)
   - Plan Trip / Co-Pilot Guide (Interactive Leaflet map + plain-English stop-by-stop checklist with landmarks + "Missed Bus / Stuck?" reroute helper)

## Tech Stack
- Frontend: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons
- Mapping: OpenStreetMap + Leaflet (`leaflet`, `react-leaflet`) — MUST load via `next/dynamic` with `{ ssr: false }`
- Database: Supabase (PostgreSQL) — Phase 1 uses Supabase-ready relational TypeScript data (`stops`, `routes`, `route_stops`) in `src/data/transitData.ts`; Phase 2 wires live Supabase queries + SQL schema.
- Deployment: GitHub + Vercel

## UI / Design Rules
- Clean, minimalist LIGHT theme with subtle glassmorphism cards (translucent white surfaces, crisp light borders, soft shadows). No dark theme or heavy gradients.
- Mobile-first responsive layout; desktop uses split-screen (planner & guide on left, interactive Leaflet map on right).

## Curated Transit Corridor (North-to-Central Bengaluru)
Seed 20–25 real stops with accurate lat/lng coordinates, landmarks, and facilities (shelter, seating, lighting, metro interchange, wheelchair access): Rajanukunte, SVIT Gate, Yelahanka New Town, Yelahanka Old Town, Kogilu Cross, Jakkur, Hebbal / Esteem Mall, Mekhri Circle, Yeshwantpur Metro, Majestic Bus Stand, MG Road Metro, Indiranagar, Manyata Tech Park, Tin Factory, etc. Seed 10–12 realistic BMTC Bus + Namma Metro routes linking these stops.

## Planned Phases
- Phase 1 (Walking Prototype): Full interactive local prototype with curated relational data, multi-modal routing engine, Leaflet map, and Co-Pilot step guide.
- Phase 2 (Supabase Backend): PostgreSQL schema (`stops`, `routes`, `route_stops`), seed SQL, and live Supabase client integration.
- Phase 3 (Polish & Deploy): One-tap deep links (Uber/Maps), mobile QA, and Vercel deployment readiness.
