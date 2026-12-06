# Walking Skeleton — Local Public Transportation Information & Route Assistance System (1BCP308)

**Phase:** 1
**Generated:** 2026-12-06T09:46:00Z

## Capability Proven End-to-End

> A Bengaluru commuter (especially a newcomer) can select a North-to-Central corridor origin and destination (e.g., *SVIT Gate → Majestic Bus Stand*), compute Public-Transport-First BMTC/Metro route options via the async `TransitRepository`, inspect the route on a client-mounted OpenStreetMap + Leaflet map, and step through the plain-English Co-Pilot checklist inside a minimalist light glassmorphism split-screen UI.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Next.js `16.5.0` App Router + React `19.3.1` + TypeScript `^5` (`strict: true`) | Already scaffolded with Turbopack (`@tailwindcss/turbopack@4.3.3`) and `cacheComponents: true`; Server Component `src/app/page.tsx` loads public transit catalog cleanly. |
| Styling & Theme | Tailwind CSS `4.3.3` light-only glassmorphism (`color-scheme: light`, zero `dark:*`) + `@layer theme, base, leaflet, components, utilities` | Enforces outdoor sunlight legibility (`UIUX-01`) and prevents Tailwind v4 Preflight (`img { max-width: 100% }`) and unlayered vendor CSS from breaking Leaflet tiles. |
| Data Layer | Relational TypeScript schema (`stops`, `routes`, `route_stops`) in `src/types/transit.ts` & `src/data/transitData.ts` behind async `TransitRepository` (`localTransitRepo.ts`) | Guarantees 1:1 structural parity with Phase 2 PostgreSQL/Supabase (`supabaseTransitRepo.ts`) and enables deterministic offline/local fallback (`DATA-03`). |
| Routing Engine | Pure TypeScript domain modules in `src/lib/transit/` (`haversine.ts`, `graph.ts`, `router.ts`, `copilot.ts`) tested with Vitest `5.1.2` | Zero browser/DOM/DB coupling; enforces Public-Transport-First tiering (`direct` → `transfer_1` → `smart_hybrid` → `fallback`), `1.35x` walk detour, bidirectional route slicing, and hub walk buffers. |
| Interactive Map | `leaflet@1.9.4` + `react-leaflet@5.0.0` loaded via `next/dynamic(..., { ssr: false })` inside `'use client'` `src/components/map/MapPane.tsx` | Complies with Next.js 16 rule forbidding `ssr: false` in Server Components; single persistent `<MapContainer>` + `ResizeObserver` `invalidateSize()` avoids React 19 StrictMode double-init errors; static `L.divIcon` prevents DOM XSS and asset 404s. |
| Auth | None (Zero-login commuter experience) | Explicit v1 guardrail (`Out of Scope`): newcomers must be able to plan trips immediately with zero login, wallet, or KYC friction. |
| Deployment Target | Vercel (Next.js App Router production build + `Referrer-Policy: strict-origin-when-cross-origin` in Phase 3) | Zero-config Next.js 16 hosting with HTTPS and OSM tile compatibility. |
| Directory Layout | `src/types/`, `src/data/`, `src/lib/repositories/`, `src/lib/transit/`, `src/components/map/`, `src/components/planner/`, `src/components/CommuterShell.tsx` | Clean Server/Client and pure-engine separation supporting unit tests, Wave 3 Walking Skeleton, and Phase 2 Supabase adapter swap. |

## Stack Touched in Phase 1

- [x] Project scaffold (`next@16.5.0`, `react@19.3.1`, `tailwindcss@4.3.3`, `@tailwindcss/turbopack@4.3.3`, `eslint@10`) + add `vitest@5.1.2`, `leaflet@1.9.4`, `react-leaflet@5.0.0`, `lucide-react@1.88.0`, `clsx@2.1.1`, `tailwind-merge@3.7.3`
- [x] Routing — `src/app/page.tsx` async Server Component + pure client-side multimodal `planJourneys()` & `rerouteFromStop()`
- [x] Database / Repository — `TransitRepository` (`localTransitRepo.ts`) reading normalized 25-stop / 12-route corridor seed (`stops`, `routes`, `route_stops`)
- [x] UI — Light glassmorphism split-screen `CommuterShell` + dynamic `<MapPane>` + 5-step planner & Co-Pilot checklist
- [x] Deployment verification — Local `npm test`, `npm run lint`, `npm run build`, and `npm run dev` end-to-end verification

## Out of Scope (Deferred to Later Slices)

> Anything that is *not* in Phase 1's Walking Prototype. Be explicit so future phases build cleanly on this contract.

- Supabase PostgreSQL schema (`supabase/schema.sql`), idempotent `supabase/seed.sql`, RLS policies, and `supabaseTransitRepo` (Phase 2: `SUPA-01`, `SUPA-02`, `SUPA-03`)
- Scoped external deep links (Google Maps walking directions and scoped Uber handoff with exact `lat,lng`) (Phase 3: `DEPL-01`)
- Vercel production headers (`Referrer-Policy: strict-origin-when-cross-origin`) and Playwright mobile/desktop viewport QA (Phase 3: `DEPL-02`)
- Live BMTC bus GPS telemetry, in-app ticket booking / UPI wallets, user accounts, and multi-corridor East/South expansions (`Out of Scope` / v2)

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- Phase 2: Persist the 25-stop / 12-route corridor in Supabase PostgreSQL with `anon` read-only RLS policies and swap in cached cookie-less `supabaseTransitRepo` behind `TransitRepository` with automatic `localTransitRepo` fallback.
- Phase 3: Add scoped one-tap Google Maps walking and Uber deep links on eligible legs, verify responsive `375px` / `1280px` rendering, and harden Vercel deployment configuration.
