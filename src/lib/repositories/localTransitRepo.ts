import gtfsRaw from '@/data/bengaluru-gtfs.json';
import { CORRIDOR_PRESETS } from '@/data/transitData';
import type {
  HubWalkEdge,
  Route,
  RouteServiceTier,
  RouteStop,
  Stop,
  TransitNetwork,
} from '@/types/transit';
import type { TransitRepository } from './transitRepository';

interface CompactGtfsJson {
  tiers: RouteServiceTier[];
  stops: Array<[string, string, string, number, number, string, number]>;
  routes: Array<
    [
      string,
      string,
      string,
      number,
      number,
      number,
      number,
      string,
      Array<[number, number, number]>,
      number[]?,
    ]
  >;
  hubWalks: Array<[string, string, number, number, string]>;
}

let cachedCityNetwork: TransitNetwork | null = null;

/**
 * Strips internal BMTC depot/via shorthand tags (e.g. "285-MC YSTF-NES-DBP" -> "285-MC")
 * so commuters see the exact route number displayed on the bus front board.
 */
export function cleanBmtcRouteCode(
  rawCode: string,
  mode: 'bus' | 'metro',
): string {
  const trimmed = rawCode.trim();
  if (mode === 'metro') return trimmed;
  const spaceIdx = trimmed.indexOf(' ');
  if (spaceIdx <= 0) return trimmed;
  return trimmed.slice(0, spaceIdx).trim();
}

function buildCityWideLocalNetwork(): TransitNetwork {
  if (cachedCityNetwork) {
    return cachedCityNetwork;
  }

  const data = gtfsRaw as unknown as CompactGtfsJson;
  const tiers = data.tiers;

  const stops: Stop[] = data.stops.map((tuple) => {
    const [id, name, area, lat, lng, landmark, flags] = tuple;
    return {
      id,
      name,
      area,
      lat,
      lng,
      landmark,
      aliases: [],
      is_interchange: (flags & 1) !== 0,
      has_shelter: (flags & 2) !== 0,
      has_seating: (flags & 4) !== 0,
      has_lighting: (flags & 8) !== 0,
      is_metro_interchange: (flags & 16) !== 0,
      is_wheelchair_accessible: (flags & 32) !== 0,
    };
  });

  const stopIds = new Set(stops.map((s) => s.id));
  const routes: Route[] = [];
  const routeStops: RouteStop[] = [];

  for (const rTuple of data.routes) {
    const [
      id,
      code,
      name,
      isMetro,
      tierIdx,
      headwayMins,
      isBidirectional,
      colorHex,
      stopEntries,
      departureMins,
    ] = rTuple;

    // Extend curated 285-M corridor window to real BMTC hours (04:00 AM - 11:10 PM)
    const effectiveDepartureMins =
      id === 'bmtc-285m'
        ? Array.from({ length: 78 }, (_, idx) => 240 + idx * 15).filter((m) => m <= 1390)
        : Array.isArray(departureMins)
          ? departureMins
          : undefined;

    const mode = isMetro === 1 ? 'metro' : 'bus';
    routes.push({
      id,
      code: cleanBmtcRouteCode(code, mode),
      name,
      mode,
      service_tier: tiers[tierIdx] ?? 'ordinary',
      headway_mins: headwayMins,
      is_bidirectional: isBidirectional === 1,
      color_hex: colorHex,
      departure_mins: effectiveDepartureMins,
    });

    for (let seq = 0; seq < stopEntries.length; seq += 1) {
      const [stopIdx, minsFromStart, distKm] = stopEntries[seq];
      const stop = stops[stopIdx];
      if (!stop) continue;
      routeStops.push({
        route_id: id,
        stop_id: stop.id,
        stop_sequence: seq + 1,
        mins_from_start: minsFromStart,
        distance_from_start_km: distKm,
      });
    }
  }

  const hubWalkEdges: HubWalkEdge[] = data.hubWalks
    .filter(([fromId, toId]) => stopIds.has(fromId) && stopIds.has(toId))
    .map(([fromId, toId, distMeters, walkMins, guidance]) => ({
      from_stop_id: fromId,
      to_stop_id: toId,
      distance_meters: distMeters,
      walk_mins: walkMins,
      guidance,
    }));

  const presets = CORRIDOR_PRESETS.filter(
    (preset) =>
      stopIds.has(preset.origin_stop_id) && stopIds.has(preset.destination_stop_id),
  ).map((preset) => ({ ...preset }));

  cachedCityNetwork = {
    stops,
    routes,
    routeStops,
    hubWalkEdges,
    presets,
  };

  return cachedCityNetwork;
}

/**
 * Full Bengaluru city-wide local repository backed by compiled BMTC & BMRCL GTFS feeds.
 */
export const localTransitRepo: TransitRepository = {
  async getNetwork(): Promise<TransitNetwork> {
    return buildCityWideLocalNetwork();
  },
};
