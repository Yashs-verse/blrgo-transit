-- Local Public Transportation Information & Route Assistance System (1BCP308)
-- Phase 2 PostgreSQL / Supabase Schema
-- Mirrors src/types/transit.ts 1:1 with normalized relational integrity and public read-only RLS.

-- 1. Stops table (25+ North-to-Central Bengaluru corridor stops)
CREATE TABLE IF NOT EXISTS public.stops (
  id text PRIMARY KEY,
  name text NOT NULL,
  area text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  landmark text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  is_interchange boolean NOT NULL DEFAULT false,
  has_shelter boolean NOT NULL DEFAULT false,
  has_seating boolean NOT NULL DEFAULT false,
  has_lighting boolean NOT NULL DEFAULT false,
  is_metro_interchange boolean NOT NULL DEFAULT false,
  is_wheelchair_accessible boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Routes table (BMTC Bus & Namma Metro routes)
CREATE TABLE IF NOT EXISTS public.routes (
  id text PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('bus', 'metro')),
  service_tier text NOT NULL CHECK (
    service_tier IN (
      'ordinary',
      'vajra_ac',
      'vayu_vajra',
      'metro_green',
      'metro_purple',
      'metro_yellow',
      'metro_pink'
    )
  ),
  headway_mins integer NOT NULL CHECK (headway_mins > 0),
  is_bidirectional boolean NOT NULL DEFAULT true,
  color_hex text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Route stops junction table (ordered stops with cumulative travel metrics)
CREATE TABLE IF NOT EXISTS public.route_stops (
  id bigserial PRIMARY KEY,
  route_id text NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  stop_id text NOT NULL REFERENCES public.stops(id) ON DELETE CASCADE,
  stop_sequence integer NOT NULL CHECK (stop_sequence > 0),
  mins_from_start integer NOT NULL CHECK (mins_from_start >= 0),
  distance_from_start_km numeric(6,2) NOT NULL CHECK (distance_from_start_km >= 0),
  UNIQUE (route_id, stop_sequence),
  UNIQUE (route_id, stop_id)
);

-- 4. Hub walks table (explicit pedestrian interchanges between bus & metro terminals)
CREATE TABLE IF NOT EXISTS public.hub_walks (
  id bigserial PRIMARY KEY,
  from_stop_id text NOT NULL REFERENCES public.stops(id) ON DELETE CASCADE,
  to_stop_id text NOT NULL REFERENCES public.stops(id) ON DELETE CASCADE,
  distance_meters integer NOT NULL CHECK (distance_meters >= 0),
  walk_mins integer NOT NULL CHECK (walk_mins >= 0),
  guidance text NOT NULL,
  UNIQUE (from_stop_id, to_stop_id)
);

-- Lookup indexes
CREATE INDEX IF NOT EXISTS idx_stops_area
  ON public.stops (area);

CREATE INDEX IF NOT EXISTS idx_routes_mode
  ON public.routes (mode);

CREATE INDEX IF NOT EXISTS idx_route_stops_route_seq
  ON public.route_stops (route_id, stop_sequence);

CREATE INDEX IF NOT EXISTS idx_route_stops_stop_id
  ON public.route_stops (stop_id);

CREATE INDEX IF NOT EXISTS idx_hub_walks_from_stop
  ON public.hub_walks (from_stop_id);

CREATE INDEX IF NOT EXISTS idx_hub_walks_to_stop
  ON public.hub_walks (to_stop_id);

-- Row Level Security (RLS): public read-only catalog access
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_walks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access for stops" ON public.stops;
CREATE POLICY "Public read access for stops"
  ON public.stops
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read access for routes" ON public.routes;
CREATE POLICY "Public read access for routes"
  ON public.routes
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read access for route_stops" ON public.route_stops;
CREATE POLICY "Public read access for route_stops"
  ON public.route_stops
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read access for hub_walks" ON public.hub_walks;
CREATE POLICY "Public read access for hub_walks"
  ON public.hub_walks
  FOR SELECT
  TO anon, authenticated
  USING (true);
