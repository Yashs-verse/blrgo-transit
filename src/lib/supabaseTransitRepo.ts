import type { SupabaseClient } from '@supabase/supabase-js';
import { CORRIDOR_PRESETS } from '@/data/transitData';
import { getSupabaseAnonClient } from '@/lib/supabaseClient';
import type { TransitRepository } from '@/lib/repositories/transitRepository';
import type {
  HubWalkEdge,
  Route,
  RouteMode,
  RouteServiceTier,
  RouteStop,
  Stop,
  TransitNetwork,
} from '@/types/transit';

export interface SupabaseStopRow {
  id: string;
  name: string;
  area: string;
  lat: number | string;
  lng: number | string;
  landmark: string;
  aliases?: string[] | null;
  is_interchange: boolean;
  has_shelter: boolean;
  has_seating: boolean;
  has_lighting: boolean;
  is_metro_interchange: boolean;
  is_wheelchair_accessible: boolean;
  created_at?: string;
}

export interface SupabaseRouteRow {
  id: string;
  code: string;
  name: string;
  mode: RouteMode;
  service_tier: RouteServiceTier;
  headway_mins: number | string;
  is_bidirectional: boolean;
  color_hex: string;
  created_at?: string;
}

export interface SupabaseRouteStopRow {
  id?: number | string;
  route_id: string;
  stop_id: string;
  stop_sequence: number | string;
  mins_from_start: number | string;
  distance_from_start_km: number | string;
}

export interface SupabaseHubWalkRow {
  id?: number | string;
  from_stop_id: string;
  to_stop_id: string;
  distance_meters: number | string;
  walk_mins: number | string;
  guidance: string;
}

export interface SupabaseNetworkRows {
  stops: SupabaseStopRow[];
  routes: SupabaseRouteRow[];
  routeStops: SupabaseRouteStopRow[];
  hubWalks: SupabaseHubWalkRow[];
}

/**
 * Pure mapper converting raw Supabase rows into a normalized `TransitNetwork`.
 * Coerces numeric fields, sorts `routeStops` by `(route_id, stop_sequence)`,
 * filters dangling foreign keys, and attaches valid `CORRIDOR_PRESETS`.
 */
export function mapSupabaseRowsToTransitNetwork(
  rows: SupabaseNetworkRows,
): TransitNetwork {
  const stops: Stop[] = rows.stops.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    area: String(row.area),
    lat: Number(row.lat),
    lng: Number(row.lng),
    landmark: String(row.landmark),
    aliases: Array.isArray(row.aliases) ? row.aliases.map(String) : [],
    is_interchange: Boolean(row.is_interchange),
    has_shelter: Boolean(row.has_shelter),
    has_seating: Boolean(row.has_seating),
    has_lighting: Boolean(row.has_lighting),
    is_metro_interchange: Boolean(row.is_metro_interchange),
    is_wheelchair_accessible: Boolean(row.is_wheelchair_accessible),
  }));

  const routes: Route[] = rows.routes.map((row) => ({
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    mode: row.mode,
    service_tier: row.service_tier,
    headway_mins: Number(row.headway_mins),
    is_bidirectional: Boolean(row.is_bidirectional),
    color_hex: String(row.color_hex),
  }));

  const stopIds = new Set(stops.map((stop) => stop.id));
  const routeIds = new Set(routes.map((route) => route.id));

  const routeStops: RouteStop[] = rows.routeStops
    .filter((rs) => routeIds.has(rs.route_id) && stopIds.has(rs.stop_id))
    .map((rs) => ({
      route_id: String(rs.route_id),
      stop_id: String(rs.stop_id),
      stop_sequence: Number(rs.stop_sequence),
      mins_from_start: Number(rs.mins_from_start),
      distance_from_start_km: Number(rs.distance_from_start_km),
    }))
    .sort((a, b) => {
      if (a.route_id !== b.route_id) {
        return a.route_id.localeCompare(b.route_id);
      }
      return a.stop_sequence - b.stop_sequence;
    });

  const hubWalkEdges: HubWalkEdge[] = rows.hubWalks
    .filter(
      (hw) => stopIds.has(hw.from_stop_id) && stopIds.has(hw.to_stop_id),
    )
    .map((hw) => ({
      from_stop_id: String(hw.from_stop_id),
      to_stop_id: String(hw.to_stop_id),
      distance_meters: Number(hw.distance_meters),
      walk_mins: Number(hw.walk_mins),
      guidance: String(hw.guidance),
    }));

  const presets = CORRIDOR_PRESETS.filter(
    (preset) =>
      stopIds.has(preset.origin_stop_id) &&
      stopIds.has(preset.destination_stop_id),
  ).map((preset) => ({ ...preset }));

  return {
    stops,
    routes,
    routeStops,
    hubWalkEdges,
    presets,
  };
}

/**
 * Creates a `TransitRepository` backed by Supabase (`stops`, `routes`, `route_stops`, `hub_walks`).
 */
export function createSupabaseTransitRepo(
  client?: SupabaseClient | null,
): TransitRepository {
  return {
    async getNetwork(): Promise<TransitNetwork> {
      const supabase = client ?? getSupabaseAnonClient();
      if (!supabase) {
        throw new Error(
          'Supabase client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
        );
      }

      const [stopsRes, routesRes, routeStopsRes, hubWalksRes] =
        await Promise.all([
          supabase.from('stops').select('*'),
          supabase.from('routes').select('*'),
          supabase.from('route_stops').select('*'),
          supabase.from('hub_walks').select('*'),
        ]);

      if (stopsRes.error) {
        throw new Error(
          `Failed to load stops from Supabase: ${stopsRes.error.message}`,
        );
      }
      if (routesRes.error) {
        throw new Error(
          `Failed to load routes from Supabase: ${routesRes.error.message}`,
        );
      }
      if (routeStopsRes.error) {
        throw new Error(
          `Failed to load route_stops from Supabase: ${routeStopsRes.error.message}`,
        );
      }
      if (hubWalksRes.error) {
        throw new Error(
          `Failed to load hub_walks from Supabase: ${hubWalksRes.error.message}`,
        );
      }

      const stops = (stopsRes.data ?? []) as SupabaseStopRow[];
      const routes = (routesRes.data ?? []) as SupabaseRouteRow[];

      if (stops.length === 0 || routes.length === 0) {
        throw new Error(
          `Supabase transit catalog is empty or incomplete (stops=${stops.length}, routes=${routes.length}). Seed the database before querying.`,
        );
      }

      return mapSupabaseRowsToTransitNetwork({
        stops,
        routes,
        routeStops: (routeStopsRes.data ?? []) as SupabaseRouteStopRow[],
        hubWalks: (hubWalksRes.data ?? []) as SupabaseHubWalkRow[],
      });
    },
  };
}

/**
 * Default Phase 2 Supabase repository adapter using the public cookie-less anon client.
 */
export const supabaseTransitRepo: TransitRepository = createSupabaseTransitRepo();
