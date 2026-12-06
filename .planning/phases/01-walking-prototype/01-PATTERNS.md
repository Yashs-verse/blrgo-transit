# Phase 1: Walking Prototype - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 25 (4 modified starter files, 21 new greenfield files)
**Analogs found:** 9 / 25 (greenfield Next.js 16.5.0 starter; remaining 16 greenfield domain/UI files map to `01-RESEARCH.md` specs)

> **Greenfield Starter Note:** This repository is an unedited Next.js `16.5.0` starter (`package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`). No existing `src/types/`, `src/data/`, `src/lib/`, or `src/components/` files exist on disk. All analog paths below are verified git-tracked files (`git ls-files`).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `package.json` | config | batch (manifest) | `package.json` (self-modify) | exact |
| `src/app/globals.css` | config / stylesheet | transform (CSS cascade) | `src/app/globals.css` (self-modify) | exact |
| `src/app/layout.tsx` | component / layout | request-response (SSR) | `src/app/layout.tsx` (self-modify) | exact |
| `src/app/page.tsx` | component / page | request-response (SSR) | `src/app/page.tsx` (self-modify) | exact |
| `vitest.config.mts` | config | batch (test runner) | `next.config.ts`, `eslint.config.mjs` | role-match |
| `src/lib/cn.ts` | utility | transform | `eslint.config.mjs` (ESM TS helper style) | role-match |
| `src/components/CommuterShell.tsx` | component | event-driven (state) | `src/app/page.tsx`, `src/app/layout.tsx` | role-match |
| `src/components/map/MapPane.tsx` | provider / boundary | client lazy-load | `src/app/layout.tsx` (component props/export) | role-match |
| `src/components/map/MapSkeleton.tsx` | component | request-response (UI fallback) | `src/app/page.tsx` (Tailwind layout JSX) | role-match |
| `src/types/transit.ts` | model | CRUD / schema | None (greenfield) | none |
| `src/data/transitData.ts` | model / seed | static catalog | None (greenfield) | none |
| `src/lib/repositories/transitRepository.ts` | service / interface | request-response | None (greenfield) | none |
| `src/lib/repositories/localTransitRepo.ts` | service / adapter | file-I/O (in-memory) | None (greenfield) | none |
| `src/lib/transit/haversine.ts` | utility | transform | None (greenfield) | none |
| `src/lib/transit/graph.ts` | utility / index | transform | None (greenfield) | none |
| `src/lib/transit/router.ts` | service | transform | None (greenfield) | none |
| `src/lib/transit/copilot.ts` | service | transform | None (greenfield) | none |
| `src/lib/transit/__tests__/transit.test.ts` | test | batch (unit) | None (greenfield) | none |
| `src/components/map/TransitMap.tsx` | component | event-driven | None (greenfield; `react-leaflet`) | none |
| `src/components/map/MapViewportSync.tsx` | component / hook | event-driven | None (greenfield; `useMap()`) | none |
| `src/components/planner/StepStepper.tsx` | component | event-driven | None (greenfield; Tailwind glass UI) | none |
| `src/components/planner/JourneyInputPanel.tsx` | component | event-driven | None (greenfield; Tailwind glass UI) | none |
| `src/components/planner/NearbyStopsPanel.tsx` | component | transform / display | None (greenfield; Tailwind glass UI) | none |
| `src/components/planner/RouteResultsPanel.tsx` | component | transform / display | None (greenfield; Tailwind glass UI) | none |
| `src/components/planner/CoPilotGuidePanel.tsx` | component | event-driven | None (greenfield; Tailwind glass UI) | none |

---

## Pattern Assignments

### `package.json` (config, batch)

**Analog:** `package.json` (self-modification)

**Scripts & dependency structure** (`package.json` lines 5-25):
```json
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint"
  },
  "dependencies": {
    "next": "16.5.0",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@tailwindcss/turbopack": "4.3.3",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "eslint": "^10",
    "eslint-config-next": "16.5.0",
    "tailwindcss": "4.3.3",
    "typescript": "^5"
  }
```
**Pattern to apply:**
- Keep exact pinned Next/React/Tailwind versions (`next: "16.5.0"`, `react: "19.3.1"`, `tailwindcss: "4.3.3"`).
- Add `"test": "vitest run"` under `"scripts"`.
- Install runtime deps `leaflet@1.9.4`, `react-leaflet@5.0.0`, `lucide-react@1.88.0`, `clsx@2.1.1`, `tailwind-merge@3.7.3` and devDeps `@types/leaflet@1.9.23`, `vitest@5.1.2`, `@types/node@24` (after human-verify gate per `.planning/phases/01-walking-prototype/01-RESEARCH.md` lines 91-121).

---

### `src/app/globals.css` (config / stylesheet, transform)

**Analog:** `src/app/globals.css` (self-modification)

**Current starter block** (`src/app/globals.css` lines 1-26):
```css
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #171717;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: #0a0a0a;
    --foreground: #ededed;
  }
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: Arial, Helvetica, sans-serif;
}
```
**Pattern to apply** (per `01-RESEARCH.md` lines 334-367):
- Declare explicit CSS cascade order `@layer theme, base, leaflet, components, utilities;` BEFORE `@import "tailwindcss";`.
- Import `@import "leaflet/dist/leaflet.css" layer(leaflet);` so unlayered Leaflet rules cannot override Tailwind v4 utilities.
- **Remove** `@media (prefers-color-scheme: dark)` completely (lines 15-20) and set `color-scheme: light;` in `:root` with `--background: #f8fafc; --foreground: #0f172a;`.
- Preserve `@theme inline` tokens (`--font-sans`, `--font-mono`, lines 8-13).
- Inside `@layer base`, set `font-family: var(--font-geist-sans), system-ui, sans-serif;` and override Tailwind v4 Preflight's `img { max-width: 100% }` with `.leaflet-container img, .leaflet-tile { max-width: none !important; max-height: none !important; }`.

---

### `src/app/layout.tsx` (component / layout, request-response)

**Analog:** `src/app/layout.tsx` (self-modification)

**Fonts, metadata, and Next.js 16 `LayoutProps` signature** (`src/app/layout.tsx` lines 1-29):
```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Create Next App",
  description: "Generated by create next app",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```
**Pattern to apply:**
- Preserve `Geist` + `Geist_Mono` CSS variables (`lines 5-13`) and Next.js 16 typed `LayoutProps<"/">` (`line 20`).
- Update `metadata` (`lines 15-18`) to describe the Bengaluru North-to-Central Public Transit Assistant.
- Enforce light-mode surface classes on `<html>` / `<body>` (e.g. `bg-slate-50 text-slate-900`) matching `color-scheme: light`.

---

### `src/app/page.tsx` (component / page, request-response)

**Analog:** `src/app/page.tsx` (self-modification) + `src/app/layout.tsx` (Server Component exports)

**Current starter component** (`src/app/page.tsx` lines 1-69 — note dark-mode classes on lines 5-8, 16-23, 27-35, 43-58 to strip):
```tsx
export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-1 w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
```
**Pattern to apply:**
- Convert `Home` into an `async function Home()` Server Component (never add `'use client'` or `dynamic(..., { ssr: false })` here — forbidden in Next.js 16 Server Components per `01-RESEARCH.md` lines 288, 308).
- Await `const network = await getTransitNetwork();` from `@/lib/repositories/transitRepository`.
- Render `<CommuterShell initialNetwork={network} />` as the single client boundary with zero `dark:*` classes.

---

### `vitest.config.mts` (config, batch)

**Analog:** `next.config.ts` (lines 1-17), `eslint.config.mjs` (lines 1-18), `tsconfig.json` (lines 21-31)

**TypeScript ESM config & `@/*` path alias patterns** (`next.config.ts` lines 1-17; `tsconfig.json` lines 21-31):
```ts
// next.config.ts (lines 1-3, 17)
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...
};

export default nextConfig;
```
```json
// tsconfig.json (lines 21-31)
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "**/*.mts"
  ],
```
**Pattern to apply** (`01-RESEARCH.md` lines 421-437):
- Use `.mts` extension (already included in `tsconfig.json` line 31 `"**/*.mts"`).
- Resolve `@` via `fileURLToPath(new URL('./src', import.meta.url))` so `src/lib/**/*.test.ts` can use `@/` imports in Node without extra `vite-tsconfig-paths` dependency.
- Set `test: { environment: 'node', include: ['src/lib/**/*.test.ts'] }`.

---

### `src/lib/cn.ts` (utility, transform)

**Analog:** `eslint.config.mjs` (ESM export pattern) + `tsconfig.json` (`strict: true`, `@/*` alias)

**Pattern to apply:**
- Small named-export utility combining `clsx` (`ClassValue[]`) and `tailwind-merge` (`twMerge(clsx(inputs))`), typed cleanly under `tsconfig.json` `"strict": true` (line 7).

---

### `src/components/CommuterShell.tsx` (component, event-driven)

**Analog:** `src/app/page.tsx` (JSX/Tailwind structure) & `src/app/layout.tsx` (typed props)

**Component structure & font/layout conventions** (`src/app/layout.tsx` lines 20-28):
```tsx
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```
**Pattern to apply:**
- `'use client'` directive at line 1.
- Receive `initialNetwork: TransitNetwork` from Server Component `src/app/page.tsx` and compute `TransitGraph` once with `useMemo`.
- Coordinate 5-step commuter state (`step: 1 | 2 | 3 | 4 | 5`), origin/destination selection, geolocation coords/errors, `RouteFilterMode`, `selectedOption`, `checkedStopIds`, and `"Missed Bus / Stuck?"` reroute callback.
- Desktop split-screen (`lg:grid lg:grid-cols-[minmax(420px,500px)_1fr]` or `lg:grid-cols-12`) with scrollable planner/guide left and **one persistent `<MapPane>`** right; mobile toggles visibility via CSS (`hidden lg:block` / `block`) rather than conditional unmounting so `<MapContainer>` never double-initializes (`01-RESEARCH.md` lines 290, 308-309).

---

### `src/components/map/MapPane.tsx` (provider / boundary, client lazy-load)

**Analog:** `src/app/layout.tsx` (typed default export) + `01-RESEARCH.md` lines 370-386

**Exact Next.js 16 dynamic client-boundary pattern** (`01-RESEARCH.md` lines 372-385):
```tsx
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
**Pattern to apply:**
- Keep `dynamic(() => import('./TransitMap'), { ssr: false })` at module scope inside `'use client'`, never inside `src/app/page.tsx` or inside render body.

---

### `src/components/map/MapSkeleton.tsx` (component, request-response)

**Analog:** `src/app/page.tsx` (flex/layout Tailwind classes, stripped of `dark:*`)

**Layout analog** (`src/app/page.tsx` line 5):
```tsx
<div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans ...">
```
**Pattern to apply:**
- Light glassmorphism placeholder (`h-full w-full min-h-[360px] flex items-center justify-center bg-slate-100/80 border border-slate-200/80 rounded-2xl text-slate-600`) shown while Leaflet bundle hydrates client-side.

---

## Shared Patterns

### 1. TypeScript Strictness & Path Alias Convention
**Source:** `tsconfig.json` (lines 6-24), `eslint.config.mjs` (lines 1-16)
**Apply to:** All `.ts`, `.tsx`, and `.mts` files in `src/` and `vitest.config.mts`
```json
// tsconfig.json lines 6-14, 21-23
"skipLibCheck": true,
"strict": true,
"noEmit": true,
"esModuleInterop": true,
"module": "esnext",
"moduleResolution": "bundler",
"resolveJsonModule": true,
"isolatedModules": true,
"jsx": "react-jsx",
"paths": {
  "@/*": ["./src/*"]
}
```
- Always import internal modules via `@/...` (e.g. `@/types/transit`, `@/lib/cn`, `@/lib/transit/router`).
- Keep `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript` happy: no `any`, no unused imports, no `<img>` warnings when using custom `L.divIcon` / `lucide-react`.

### 2. Next.js 16 `cacheComponents` & Server/Client Boundary
**Source:** `next.config.ts` (lines 3-15), `01-RESEARCH.md` (lines 56-60, 307-309, 370-386)
**Apply to:** `src/app/page.tsx`, `src/lib/repositories/*`, `src/components/CommuterShell.tsx`, `src/components/map/*`
```ts
// next.config.ts lines 3-15
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};
```
- `src/app/page.tsx` remains an async Server Component loading static/public transit data via `getTransitNetwork()` (stateless, no `cookies()`/`headers()`).
- Pure domain logic (`src/lib/transit/*`) has **zero** browser/DOM/React/Next imports so it runs identically in Server Components, Client Components, and Vitest (`environment: 'node'`).
- `next/dynamic(..., { ssr: false })` lives strictly inside `'use client'` `src/components/map/MapPane.tsx`.
- `<MapContainer>` stays mounted once across all 5 steps; `MapViewportSync.tsx` attaches a `ResizeObserver` calling `map.invalidateSize()` (`01-RESEARCH.md` lines 399-405) to handle mobile view switches and React `<Activity>` preservation.

### 3. Light-Only Glassmorphism & Tailwind v4 `@layer` Cascade
**Source:** `src/app/globals.css` (lines 1-26), `01-RESEARCH.md` (lines 311-314, 327-367)
**Apply to:** `src/app/globals.css`, `src/app/layout.tsx`, and all `src/components/**/*`
- Zero `dark:` Tailwind classes and zero `@media (prefers-color-scheme: dark)` CSS blocks; `color-scheme: light` enforced on `:root`.
- Primary floating overlays/headers/steppers (`z-[1000]` over map): `bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-sm`.
- Dense scrollable stop/route list cards (to avoid mobile scroll jank over Leaflet tiles, `01-RESEARCH.md` lines 327-329): crisp `bg-white/95 border border-slate-200/80 shadow-sm` without heavy `backdrop-blur-xl`.
- Distinct semantic mode accents: BMTC Ordinary (`emerald`/`teal`), Vajra AC (`sky`/`blue`), Namma Metro Green (`green-600`), Namma Metro Purple (`purple-600`), Walk (`slate`), Connector/Fallback (`amber`).

### 4. Spatial & DOM Security Guardrails (ASVS Level 1)
**Source:** `01-RESEARCH.md` (lines 488-505)
**Apply to:** `src/lib/transit/haversine.ts`, `src/components/map/TransitMap.tsx`, `src/components/planner/JourneyInputPanel.tsx`
- Validate geolocation coordinates with `Number.isFinite(lat) && Number.isFinite(lng)` before Haversine loops; show out-of-corridor notice when nearest stop `> 5 km`.
- Keep Leaflet `L.divIcon({ html: ... })` strictly static markup (zero dynamic stop names, landmarks, or user queries interpolated into HTML strings); render all dynamic text inside React `<Popup>` / `<Tooltip>` JSX.
- Load OSM tiles strictly from `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` with OpenStreetMap attribution.

### 5. Public-Transport-First Routing & Bidirectional Slicing Guardrails
**Source:** `01-RESEARCH.md` (lines 161-203, 287-293, 467-470)
**Apply to:** `src/data/transitData.ts`, `src/lib/transit/haversine.ts`, `src/lib/transit/graph.ts`, `src/lib/transit/router.ts`, `src/lib/transit/copilot.ts`
- Pedestrian walk distance uses `rawKm * 1.35` at `75 m/min` (`Math.ceil((rawKm * 1.35 * 1000) / 75)`).
- Route slicing supports both `origIdx < destIdx` (forward) and `origIdx > destIdx` (reverse slice) when `is_bidirectional` is true.
- Hub transfers (`majestic-bus ↔ majestic-metro`: `400 m` / `6 min`; `tin-factory ↔ kr-puram-metro`: `950 m` / `11 min`) are explicit `HUB_WALK_EDGES`, never `0 min` teleports.
- Tier ordering is strictly preserved: Tier 1 (Direct BMTC/Metro) → Tier 2 (1-Transfer Bus↔Bus / Bus↔Metro / Metro↔Metro) → Tier 3 (`Smart Hybrid`, strictly gated on `rawHaversineKm > 1.0` or avoiding `>= 2` transfers) → Tier 4 (`Secondary Fair-Fare Fallback`, collapsed UI, Bengaluru RTA `₹36` base 2 km + `₹18/km`). Filter modes (`Cheapest`, `Balanced`, `Fewest Transfers`) sort within public-transit tiers before any fallback.

---

## No Analog Found

This repository is a clean Next.js `16.5.0` starter with no existing domain models, data repositories, routing engine, tests, Leaflet map components, or multi-step planner UI. The planner should author these greenfield modules directly from `01-RESEARCH.md` specifications and the Shared Patterns above:

| File | Role | Data Flow | Guidance Source in `01-RESEARCH.md` |
|------|------|-----------|-------------------------------------|
| `src/types/transit.ts` | model | CRUD / schema | `DATA-01`..`ROUT-04` (lines 23-38, 129-184) |
| `src/data/transitData.ts` | model / seed | static catalog | 25 stops + 12 routes + 5 presets (lines 125-202) |
| `src/lib/repositories/transitRepository.ts` | service / interface | request-response | `DATA-03` async `TransitRepository` boundary (lines 25, 56, 210) |
| `src/lib/repositories/localTransitRepo.ts` | service / adapter | file-I/O (in-memory) | `DATA-03` Phase 1 adapter over `transitData.ts` (lines 25, 243) |
| `src/lib/transit/haversine.ts` | utility | transform | `DISC-02`, `DISC-05` `1.35x` walk + `>5 km` geofence (lines 30, 245, 503) |
| `src/lib/transit/graph.ts` | utility / index | transform | Bidirectional index + `HUB_WALK_EDGES` (lines 178-184, 246) |
| `src/lib/transit/router.ts` | service | transform | Tier 1–4 routing, Bengaluru fare slabs, `rerouteFromStop` (lines 185-195, 247, 467-470) |
| `src/lib/transit/copilot.ts` | service | transform | `GUIDE-02` stop checklist, 2-stop alert, hub cues (lines 36, 248) |
| `src/lib/transit/__tests__/transit.test.ts` | test | batch (unit) | Wave 1 Vitest suite covering bidirectional, `1.35x`, `>1 km`, fallback, reroute (lines 273, 421-437) |
| `src/components/map/TransitMap.tsx` | component | event-driven | `GUIDE-01` `react-leaflet@5.0.0`, `L.divIcon`, `<CircleMarker>`, `<Polyline>`, JSX `<Popup>` (lines 35, 254, 502) |
| `src/components/map/MapViewportSync.tsx` | component / hook | event-driven | `useMap()`, `ResizeObserver` `invalidateSize()`, `flyTo`/`fitBounds` (lines 390-417) |
| `src/components/planner/StepStepper.tsx` | component | event-driven | 5-step commuter progress bar (lines 258, 282) |
| `src/components/planner/JourneyInputPanel.tsx` | component | event-driven | `DISC-01`..`DISC-04` autocomplete, swap, 2-step GPS, 5 presets, 3-way filter (lines 26-29, 196-202, 282, 323-325) |
| `src/components/planner/NearbyStopsPanel.tsx` | component | transform / display | `DISC-05` nearby stops, walk times, route badges, 5 facility icons, `>1 km` notice (lines 30, 283) |
| `src/components/planner/RouteResultsPanel.tsx` | component | transform / display | `ROUT-01`..`ROUT-04` Tier 1–3 cards, mode chain, ₹ compare, collapsed Tier 4 fallback (lines 31-34, 284) |
| `src/components/planner/CoPilotGuidePanel.tsx` | component | event-driven | `GUIDE-02`, `GUIDE-03` stop checklist + `"Missed Bus / Stuck?"` rerouter (lines 36-37, 285) |

---

## Metadata

**Analog search scope:** Repository root (`package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`), `src/app/`, and `.planning/phases/01-walking-prototype/01-RESEARCH.md` (verified against `git ls-files`)
**Files scanned:** 8 tracked source/config/planning files
**Pattern extraction date:** 2026-12-06
