import {
  computeWalkDistanceKm,
  computeWalkMinutes,
  estimateRapidoBikeFareInr,
  estimateRtaAutoMeterFareInr,
  estimateTransitFareInr,
  estimateUberCabFareInr,
  haversineDistanceKm,
  isValidLatLng,
} from '@/lib/geo';
import type {
  CoPilotStep,
  HubWalkEdge,
  JourneyLeg,
  JourneyOption,
  JourneySearchResult,
  JourneyTier,
  LatLngPoint,
  NearbyStopResult,
  Route,
  RouteFilterMode,
  RouteStop,
  Stop,
  StopDepartureSchedule,
  TransitNetwork,
} from '@/types/transit';

const WALK_COLOR_HEX = '#64748B';
const CONNECTOR_COLOR_HEX = '#F97316';
const SAME_HUB_TRANSFER_WALK_MINS = 2;
const GRID_CELL_DEG = 0.006; // ~660m spatial index cell
const MAX_TRANSFER_WALK_KM = 0.45;

export interface SpatialTransferNeighbor {
  toStopId: string;
  distanceMeters: number;
  walkMins: number;
  guidance?: string;
}

export interface TransitGraph {
  network: TransitNetwork;
  stopsById: Map<string, Stop>;
  routesById: Map<string, Route>;
  routeStopsByRouteId: Map<string, RouteStop[]>;
  stopToRouteIds: Map<string, string[]>;
  hubWalksByFromStopId: Map<string, HubWalkEdge[]>;
  spatialGrid: Map<string, Stop[]>;
  transferCache: Map<string, SpatialTransferNeighbor[]>;
}

export interface PlanJourneysParams {
  originStopId?: string;
  destinationStopId?: string;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  filter: RouteFilterMode;
  graph: TransitGraph;
  excludeRouteIds?: string[];
  departureMins?: number;
}

export interface RerouteFromStopParams {
  currentStopId: string;
  destinationStopId: string;
  missedRouteId: string;
  filter: RouteFilterMode;
  graph: TransitGraph;
  departureMins?: number;
}

/**
 * Returns current local time in Bengaluru (Asia/Kolkata) as minutes from midnight (0..1439).
 */
export function getCurrentBengaluruMinutes(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '0';
    const minutePart = parts.find((p) => p.type === 'minute')?.value ?? '0';
    const hours = Number.parseInt(hourPart, 10) % 24;
    const mins = Number.parseInt(minutePart, 10) % 60;
    return hours * 60 + mins;
  } catch {
    // Fallback to IST offset (+05:30 = +330 mins)
    const utcMins = now.getUTCHours() * 60 + now.getUTCMinutes();
    return (utcMins + 330) % 1440;
  }
}

/**
 * Parses a "HH:MM" 24-hour clock string into minutes from midnight (0..1439).
 */
export function parseTimeToMinutes(timeStr?: string | null): number | undefined {
  if (!timeStr) return undefined;
  const trimmed = timeStr.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return undefined;
  const hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) return undefined;
  if (hours < 0 || hours > 24 || mins < 0 || mins > 59) return undefined;
  if (hours === 24 && mins > 0) return undefined;
  return (hours % 24) * 60 + mins;
}

/**
 * Formats minutes from midnight into human-readable 12-hour IST string (e.g. "7:22 PM").
 */
export function formatMinutes12h(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(norm / 60);
  const mins = norm % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${mins.toString().padStart(2, '0')} ${period}`;
}

/**
 * Formats minutes from midnight into 24-hour "HH:MM" string.
 */
export function formatMinutes24h(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(norm / 60);
  const mins = norm % 60;
  return `${hours24.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

function getGridKey(lat: number, lng: number): string {
  const gx = Math.floor(lat / GRID_CELL_DEG);
  const gy = Math.floor(lng / GRID_CELL_DEG);
  return `${gx}:${gy}`;
}

/**
 * Builds an indexed in-memory transit graph with spatial grid lookup and bidirectional hub walk edges.
 */
export function buildTransitGraph(network: TransitNetwork): TransitGraph {
  const stopsById = new Map<string, Stop>();
  const spatialGrid = new Map<string, Stop[]>();

  for (const stop of network.stops) {
    stopsById.set(stop.id, stop);
    if (isValidLatLng(stop.lat, stop.lng)) {
      const key = getGridKey(stop.lat, stop.lng);
      const cell = spatialGrid.get(key);
      if (cell) {
        cell.push(stop);
      } else {
        spatialGrid.set(key, [stop]);
      }
    }
  }

  const routesById = new Map<string, Route>();
  for (const route of network.routes) {
    routesById.set(route.id, route);
  }

  const routeStopsByRouteId = new Map<string, RouteStop[]>();
  for (const rs of network.routeStops) {
    if (!routesById.has(rs.route_id) || !stopsById.has(rs.stop_id)) {
      continue;
    }
    const list = routeStopsByRouteId.get(rs.route_id);
    if (list) {
      list.push(rs);
    } else {
      routeStopsByRouteId.set(rs.route_id, [rs]);
    }
  }

  for (const [routeId, list] of routeStopsByRouteId.entries()) {
    let needsSort = false;
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].stop_sequence < list[i - 1].stop_sequence) {
        needsSort = true;
        break;
      }
    }
    if (needsSort) {
      list.sort((a, b) => a.stop_sequence - b.stop_sequence);
      routeStopsByRouteId.set(routeId, list);
    }
  }

  const stopToRouteIds = new Map<string, string[]>();
  for (const route of network.routes) {
    const orderedStops = routeStopsByRouteId.get(route.id) ?? [];
    for (const rs of orderedStops) {
      const existing = stopToRouteIds.get(rs.stop_id);
      if (existing) {
        if (existing[existing.length - 1] !== route.id && !existing.includes(route.id)) {
          existing.push(route.id);
        }
      } else {
        stopToRouteIds.set(rs.stop_id, [route.id]);
      }
    }
  }

  const hubWalksByFromStopId = new Map<string, HubWalkEdge[]>();
  const addDirectedHubEdge = (edge: HubWalkEdge) => {
    if (!stopsById.has(edge.from_stop_id) || !stopsById.has(edge.to_stop_id)) {
      return;
    }
    const list = hubWalksByFromStopId.get(edge.from_stop_id) ?? [];
    if (!list.some((item) => item.to_stop_id === edge.to_stop_id)) {
      list.push(edge);
      hubWalksByFromStopId.set(edge.from_stop_id, list);
    }
  };

  for (const edge of network.hubWalkEdges) {
    addDirectedHubEdge({ ...edge });
    addDirectedHubEdge({
      from_stop_id: edge.to_stop_id,
      to_stop_id: edge.from_stop_id,
      distance_meters: edge.distance_meters,
      walk_mins: edge.walk_mins,
      guidance: edge.guidance,
    });
  }

  return {
    network,
    stopsById,
    routesById,
    routeStopsByRouteId,
    stopToRouteIds,
    hubWalksByFromStopId,
    spatialGrid,
    transferCache: new Map(),
  };
}

/**
 * Returns candidate stops within `radiusKm` using the spatial grid index.
 */
function queryStopsWithinRadius(
  point: LatLngPoint,
  radiusKm: number,
  graph: TransitGraph,
): Array<{ stop: Stop; rawKm: number }> {
  if (!isValidLatLng(point.lat, point.lng)) return [];
  const degSpan = Math.ceil((radiusKm / 111) / GRID_CELL_DEG) + 1;
  const gx0 = Math.floor(point.lat / GRID_CELL_DEG);
  const gy0 = Math.floor(point.lng / GRID_CELL_DEG);

  const hits: Array<{ stop: Stop; rawKm: number }> = [];
  for (let dx = -degSpan; dx <= degSpan; dx += 1) {
    for (let dy = -degSpan; dy <= degSpan; dy += 1) {
      const cell = graph.spatialGrid.get(`${gx0 + dx}:${gy0 + dy}`);
      if (!cell) continue;
      for (const stop of cell) {
        const rawKm = haversineDistanceKm(point, stop);
        if (rawKm <= radiusKm) {
          hits.push({ stop, rawKm });
        }
      }
    }
  }
  hits.sort((a, b) => a.rawKm - b.rawKm || a.stop.id.localeCompare(b.stop.id));
  return hits;
}

/**
 * Memoized pedestrian transfer neighbors (explicit HUB_WALK_EDGES + nearby stops <= 450m).
 */
function getTransferNeighbors(
  stopId: string,
  graph: TransitGraph,
): SpatialTransferNeighbor[] {
  const cached = graph.transferCache.get(stopId);
  if (cached) return cached;

  const origin = graph.stopsById.get(stopId);
  if (!origin) return [];

  const result: SpatialTransferNeighbor[] = [];
  const seen = new Set<string>([stopId]);

  for (const edge of graph.hubWalksByFromStopId.get(stopId) ?? []) {
    if (seen.has(edge.to_stop_id)) continue;
    seen.add(edge.to_stop_id);
    result.push({
      toStopId: edge.to_stop_id,
      distanceMeters: edge.distance_meters,
      walkMins: edge.walk_mins,
      guidance: edge.guidance,
    });
  }

  const nearby = queryStopsWithinRadius(origin, MAX_TRANSFER_WALK_KM, graph);
  let spatialAdded = 0;
  for (const { stop, rawKm } of nearby) {
    if (seen.has(stop.id)) continue;
    seen.add(stop.id);
    result.push({
      toStopId: stop.id,
      distanceMeters: Math.round(computeWalkDistanceKm(rawKm) * 1000),
      walkMins: Math.max(1, computeWalkMinutes(rawKm)),
    });
    spatialAdded += 1;
    if (spatialAdded >= 6) break;
  }

  graph.transferCache.set(stopId, result);
  return result;
}

/**
 * Finds nearest corridor/city stops sorted by straight-line distance with 1.35x walk estimates.
 * Uses the spatial grid when a `TransitGraph` is supplied, falling back gracefully for raw networks.
 */
export function findNearbyStops(
  point: LatLngPoint,
  networkOrGraph: TransitNetwork | TransitGraph,
  limit = 5,
): NearbyStopResult[] {
  if (!isValidLatLng(point.lat, point.lng) || limit <= 0) {
    return [];
  }

  const isGraph = 'stopsById' in networkOrGraph;
  const network = isGraph ? networkOrGraph.network : networkOrGraph;

  let candidates: Array<{ stop: Stop; rawKm: number }> = [];
  if (isGraph) {
    for (const radius of [1.5, 4.0, 12.0]) {
      candidates = queryStopsWithinRadius(point, radius, networkOrGraph);
      if (candidates.length >= limit) break;
    }
  }

  if (candidates.length < limit) {
    candidates = network.stops
      .map((stop) => ({
        stop,
        rawKm: haversineDistanceKm(point, { lat: stop.lat, lng: stop.lng }),
      }))
      .sort((a, b) => a.rawKm - b.rawKm || a.stop.id.localeCompare(b.stop.id));
  }

  const sliced = candidates.slice(0, limit);

  if (isGraph) {
    return sliced.map(({ stop, rawKm }) => {
      const routeIds = networkOrGraph.stopToRouteIds.get(stop.id) ?? [];
      const routes: Route[] = [];
      const seenCodes = new Set<string>();
      for (const rid of routeIds) {
        const r = networkOrGraph.routesById.get(rid);
        if (!r || seenCodes.has(r.code)) continue;
        seenCodes.add(r.code);
        routes.push(r);
        if (routes.length >= 24) break;
      }
      return {
        stop,
        rawKm,
        walkKm: computeWalkDistanceKm(rawKm),
        walkMins: computeWalkMinutes(rawKm),
        routes,
        requiresConnector: rawKm > 1.0,
      };
    });
  }

  const routesById = new Map(network.routes.map((r) => [r.id, r]));
  const targetStopIds = new Set(sliced.map((c) => c.stop.id));
  const stopRoutesMap = new Map<string, Route[]>();

  for (const rs of network.routeStops) {
    if (!targetStopIds.has(rs.stop_id)) continue;
    const route = routesById.get(rs.route_id);
    if (!route) continue;
    const list = stopRoutesMap.get(rs.stop_id) ?? [];
    if (!list.some((r) => r.id === route.id)) {
      list.push(route);
      stopRoutesMap.set(rs.stop_id, list);
    }
  }

  return sliced.map(({ stop, rawKm }) => ({
    stop,
    rawKm,
    walkKm: computeWalkDistanceKm(rawKm),
    walkMins: computeWalkMinutes(rawKm),
    routes: stopRoutesMap.get(stop.id) ?? [],
    requiresConnector: rawKm > 1.0,
  }));
}

/**
 * Fast server-side stop search across all Bengaluru stops and route codes.
 */
export function searchStops(
  query: string,
  graph: TransitGraph,
  limit = 20,
): Array<{ stop: Stop; routeCount: number; hasBus: boolean; hasMetro: boolean }> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return graph.network.stops
      .filter((s) => s.is_metro_interchange || s.is_interchange)
      .slice(0, limit)
      .map((stop) => summarizeStopModes(stop, graph));
  }

  const scored: Array<{ stop: Stop; score: number; routeCount: number }> = [];
  for (const stop of graph.network.stops) {
    const nameLower = stop.name.toLowerCase();
    const areaLower = stop.area.toLowerCase();
    const routeIds = graph.stopToRouteIds.get(stop.id) ?? [];
    const routeCount = routeIds.length;

    let score = -1;
    if (nameLower === q) score = 1000;
    else if (nameLower.startsWith(q)) score = 800;
    else if (nameLower.includes(q)) score = 600;
    else if (areaLower.startsWith(q)) score = 450;
    else if (areaLower.includes(q)) score = 350;
    else if (stop.aliases.some((a) => a.toLowerCase().includes(q))) score = 300;
    else if (stop.landmark.toLowerCase().includes(q)) score = 200;

    if (score >= 0) {
      const metroBoost = stop.is_metro_interchange ? 80 : 0;
      const hubBoost = Math.min(60, Math.floor(routeCount / 5));
      scored.push({ stop, score: score + metroBoost + hubBoost, routeCount });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.routeCount - a.routeCount ||
      a.stop.name.localeCompare(b.stop.name),
  );

  return scored.slice(0, limit).map((item) => summarizeStopModes(item.stop, graph));
}

function summarizeStopModes(
  stop: Stop,
  graph: TransitGraph,
): { stop: Stop; routeCount: number; hasBus: boolean; hasMetro: boolean } {
  const rids = graph.stopToRouteIds.get(stop.id) ?? [];
  let hasBus = false;
  let hasMetro = stop.is_metro_interchange;
  for (const rid of rids) {
    const r = graph.routesById.get(rid);
    if (!r) continue;
    if (r.mode === 'bus') hasBus = true;
    if (r.mode === 'metro') hasMetro = true;
    if (hasBus && hasMetro) break;
  }
  return { stop, routeCount: rids.length, hasBus, hasMetro };
}

/**
 * Returns stops inside a bounding box, filtered by zoom density so the map stays responsive.
 */
export function getStopsInBounds(
  bounds: { south: number; west: number; north: number; east: number },
  zoom: number,
  graph: TransitGraph,
  limit = 260,
): Stop[] {
  const candidates: Array<{ stop: Stop; weight: number }> = [];
  const minZoomForLocalStops = zoom >= 14.5;

  for (const stop of graph.network.stops) {
    if (
      stop.lat < bounds.south ||
      stop.lat > bounds.north ||
      stop.lng < bounds.west ||
      stop.lng > bounds.east
    ) {
      continue;
    }

    const degree = (graph.stopToRouteIds.get(stop.id) ?? []).length;
    if (!minZoomForLocalStops && !stop.is_metro_interchange && !stop.is_interchange && degree < 15) {
      continue;
    }

    const weight =
      (stop.is_metro_interchange ? 1000 : 0) +
      (stop.is_interchange ? 200 : 0) +
      degree;
    candidates.push({ stop, weight });
  }

  candidates.sort((a, b) => b.weight - a.weight);
  return candidates.slice(0, limit).map((c) => c.stop);
}

function formatModeLabel(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return `BMTC ${leg.routeCode ?? ''}`.trim();
  }
  if (leg.mode === 'metro') {
    if (leg.routeCode === 'GREEN-LINE') return 'Metro Green';
    if (leg.routeCode === 'PURPLE-LINE') return 'Metro Purple';
    if (leg.routeCode === 'YELLOW-LINE') return 'Metro Yellow';
    if (leg.routeCode === 'PINK-LINE') return 'Metro Pink';
    return `Metro ${leg.routeCode ?? ''}`.trim();
  }
  if (leg.mode === 'walk') {
    return `Walk ${leg.durationMins}m`;
  }
  const shortProvider = leg.providerName?.split(' ')[0] ?? 'Connector';
  return `${shortProvider} ${leg.durationMins}m`;
}

function buildModeChain(legs: JourneyLeg[]): string[] {
  return legs.map(formatModeLabel);
}

function getPrimaryRouteCode(option: JourneyOption): string {
  const firstTransit = option.legs.find((l) => l.routeCode);
  return firstTransit?.routeCode ?? option.legs[0]?.providerName ?? option.title;
}

function getServiceStatusRank(
  status?: 'operating' | 'last_bus' | 'after_hours',
): number {
  if (status === 'after_hours') return 1;
  return 0;
}

function getBalancedScore(option: JourneyOption): number {
  const waitPenalty =
    option.serviceStatus !== 'after_hours'
      ? Math.min(60, option.nextDepartureInMins ?? 0) * 0.65
      : 0;
  return (
    option.totalDurationMins +
    option.totalFareInr * 0.5 +
    option.transferCount * 10 +
    waitPenalty
  );
}

function getTierRank(tier: JourneyTier): number {
  switch (tier) {
    case 'direct':
      return 1;
    case 'transfer_1':
      return 2;
    case 'transfer_2':
      return 3;
    case 'smart_hybrid':
      return 4;
    case 'fallback':
      return 5;
  }
}

function compareWithinTier(
  a: JourneyOption,
  b: JourneyOption,
  filter: RouteFilterMode,
): number {
  const statusDiff =
    getServiceStatusRank(a.serviceStatus) - getServiceStatusRank(b.serviceStatus);
  if (statusDiff !== 0) return statusDiff;

  if (filter === 'cheapest') {
    return (
      a.totalFareInr - b.totalFareInr ||
      a.totalDurationMins - b.totalDurationMins ||
      (a.nextDepartureInMins ?? 0) - (b.nextDepartureInMins ?? 0) ||
      a.transferCount - b.transferCount ||
      a.id.localeCompare(b.id)
    );
  }
  if (filter === 'fewest_transfers') {
    return (
      a.transferCount - b.transferCount ||
      a.totalDurationMins - b.totalDurationMins ||
      a.totalFareInr - b.totalFareInr ||
      (a.nextDepartureInMins ?? 0) - (b.nextDepartureInMins ?? 0) ||
      a.id.localeCompare(b.id)
    );
  }
  return (
    getBalancedScore(a) - getBalancedScore(b) ||
    a.totalDurationMins - b.totalDurationMins ||
    a.totalFareInr - b.totalFareInr ||
    a.id.localeCompare(b.id)
  );
}

function sortPrimaryOptions(
  options: JourneyOption[],
  filter: RouteFilterMode,
): JourneyOption[] {
  return [...options].sort((a, b) => {
    const tierDiff = getTierRank(a.tier) - getTierRank(b.tier);
    if (tierDiff !== 0) return tierDiff;
    return compareWithinTier(a, b, filter);
  });
}

function createTransitLeg(
  route: Route,
  orderedStops: RouteStop[],
  boardIdx: number,
  alightIdx: number,
  graph: TransitGraph,
): JourneyLeg {
  const boardRs = orderedStops[boardIdx];
  const alightRs = orderedStops[alightIdx];
  const boardStop = graph.stopsById.get(boardRs.stop_id)!;
  const alightStop = graph.stopsById.get(alightRs.stop_id)!;

  const isReverse = alightIdx < boardIdx;
  const intermediateStops: Stop[] = [];

  if (!isReverse) {
    for (let i = boardIdx + 1; i < alightIdx; i += 1) {
      const stop = graph.stopsById.get(orderedStops[i].stop_id);
      if (stop) intermediateStops.push(stop);
    }
  } else {
    for (let i = boardIdx - 1; i > alightIdx; i -= 1) {
      const stop = graph.stopsById.get(orderedStops[i].stop_id);
      if (stop) intermediateStops.push(stop);
    }
  }

  const durationMins = Math.max(
    1,
    Math.abs(alightRs.mins_from_start - boardRs.mins_from_start),
  );
  const distanceKm = Math.max(
    0.5,
    Number(
      Math.abs(
        alightRs.distance_from_start_km - boardRs.distance_from_start_km,
      ).toFixed(2),
    ),
  );
  const fareInr = estimateTransitFareInr(route.service_tier, distanceKm);
  const totalStops = intermediateStops.length + 1;
  const modePrefix = route.mode === 'metro' ? 'Namma Metro' : 'BMTC';

  return {
    mode: route.mode,
    routeId: route.id,
    routeCode: route.code,
    routeName: route.name,
    serviceTier: route.service_tier,
    colorHex: route.color_hex,
    fromStopId: boardStop.id,
    fromName: boardStop.name,
    toStopId: alightStop.id,
    toName: alightStop.name,
    fromLatLng: { lat: boardStop.lat, lng: boardStop.lng },
    toLatLng: { lat: alightStop.lat, lng: alightStop.lng },
    intermediateStops,
    durationMins,
    distanceKm,
    fareInr,
    instruction: `Board ${modePrefix} ${route.code} at ${boardStop.name} towards ${alightStop.name} (${totalStops} ${totalStops === 1 ? 'stop' : 'stops'}, ~${durationMins} mins).`,
    landmarkCue: boardStop.landmark,
    headwayMins: route.headway_mins,
  };
}

function createWalkLeg(params: {
  fromStopId?: string;
  fromName: string;
  toStopId?: string;
  toName: string;
  fromLatLng: LatLngPoint;
  toLatLng: LatLngPoint;
  distanceKm: number;
  durationMins: number;
  instruction: string;
  landmarkCue?: string;
}): JourneyLeg {
  return {
    mode: 'walk',
    colorHex: WALK_COLOR_HEX,
    fromStopId: params.fromStopId,
    fromName: params.fromName,
    toStopId: params.toStopId,
    toName: params.toName,
    fromLatLng: params.fromLatLng,
    toLatLng: params.toLatLng,
    intermediateStops: [],
    durationMins: Math.max(1, params.durationMins),
    distanceKm: Number(params.distanceKm.toFixed(2)),
    fareInr: 0,
    instruction: params.instruction,
    landmarkCue: params.landmarkCue,
  };
}

function createConnectorLeg(params: {
  providerName: string;
  fromStopId?: string;
  fromName: string;
  toStopId?: string;
  toName: string;
  fromLatLng: LatLngPoint;
  toLatLng: LatLngPoint;
  distanceKm: number;
  durationMins: number;
  fareInr: number;
  instruction: string;
  landmarkCue?: string;
}): JourneyLeg {
  return {
    mode: 'connector',
    colorHex: CONNECTOR_COLOR_HEX,
    fromStopId: params.fromStopId,
    fromName: params.fromName,
    toStopId: params.toStopId,
    toName: params.toName,
    fromLatLng: params.fromLatLng,
    toLatLng: params.toLatLng,
    intermediateStops: [],
    durationMins: Math.max(2, params.durationMins),
    distanceKm: Number(params.distanceKm.toFixed(2)),
    fareInr: Math.round(params.fareInr),
    instruction: params.instruction,
    landmarkCue: params.landmarkCue,
    providerName: params.providerName,
  };
}

function finalizeOption(params: {
  id: string;
  tier: JourneyTier;
  title: string;
  legs: JourneyLeg[];
  transferCount: number;
  extraWaitMins?: number;
  directCabFareInr: number;
  connectorReason?: string;
}): JourneyOption {
  const totalFareInr = params.legs.reduce((sum, leg) => sum + leg.fareInr, 0);
  const legDurationSum = params.legs.reduce(
    (sum, leg) => sum + leg.durationMins,
    0,
  );
  const totalDurationMins = legDurationSum + (params.extraWaitMins ?? 0);
  const savingsVsCabInr = Math.max(0, params.directCabFareInr - totalFareInr);

  return {
    id: params.id,
    tier: params.tier,
    title: params.title,
    legs: params.legs,
    totalFareInr,
    totalDurationMins,
    transferCount: params.transferCount,
    modeChain: buildModeChain(params.legs),
    savingsVsCabInr,
    directCabFareInr: params.directCabFareInr,
    connectorReason: params.connectorReason,
  };
}

function findDirectRouteMatches(
  originStopId: string,
  destinationStopId: string,
  graph: TransitGraph,
  excluded: Set<string>,
): Array<{ route: Route; leg: JourneyLeg }> {
  const originRoutes = graph.stopToRouteIds.get(originStopId) ?? [];
  const destRoutesSet = new Set(graph.stopToRouteIds.get(destinationStopId) ?? []);
  const matches: Array<{ route: Route; leg: JourneyLeg }> = [];

  for (const routeId of originRoutes) {
    if (excluded.has(routeId) || !destRoutesSet.has(routeId)) continue;
    const route = graph.routesById.get(routeId);
    if (!route) continue;
    const orderedStops = graph.routeStopsByRouteId.get(route.id);
    if (!orderedStops) continue;

    const boardIdx = orderedStops.findIndex((rs) => rs.stop_id === originStopId);
    const alightIdx = orderedStops.findIndex((rs) => rs.stop_id === destinationStopId);
    if (boardIdx === -1 || alightIdx === -1 || boardIdx === alightIdx) continue;
    if (alightIdx < boardIdx && !route.is_bidirectional) continue;

    matches.push({
      route,
      leg: createTransitLeg(route, orderedStops, boardIdx, alightIdx, graph),
    });
  }

  return matches;
}

function resolveEndpointWalks(params: {
  originStop: Stop;
  destinationStop: Stop;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
}) {
  const accessRawKm =
    params.originPoint && isValidLatLng(params.originPoint.lat, params.originPoint.lng)
      ? haversineDistanceKm(params.originPoint, params.originStop)
      : 0;

  const egressRawKm =
    params.destinationPoint &&
    isValidLatLng(params.destinationPoint.lat, params.destinationPoint.lng)
      ? haversineDistanceKm(params.destinationStop, params.destinationPoint)
      : 0;

  const accessWalkLeg =
    params.originPoint && accessRawKm > 0.03 && accessRawKm <= 1.0
      ? createWalkLeg({
          fromName: 'Your Location',
          toStopId: params.originStop.id,
          toName: params.originStop.name,
          fromLatLng: params.originPoint,
          toLatLng: { lat: params.originStop.lat, lng: params.originStop.lng },
          distanceKm: computeWalkDistanceKm(accessRawKm),
          durationMins: computeWalkMinutes(accessRawKm),
          instruction: `Walk ~${computeWalkMinutes(accessRawKm)} mins (${computeWalkDistanceKm(accessRawKm).toFixed(2)} km) to ${params.originStop.name}.`,
          landmarkCue: params.originStop.landmark,
        })
      : null;

  const egressWalkLeg =
    params.destinationPoint && egressRawKm > 0.03 && egressRawKm <= 1.0
      ? createWalkLeg({
          fromStopId: params.destinationStop.id,
          fromName: params.destinationStop.name,
          toName: 'Destination',
          fromLatLng: {
            lat: params.destinationStop.lat,
            lng: params.destinationStop.lng,
          },
          toLatLng: params.destinationPoint,
          distanceKm: computeWalkDistanceKm(egressRawKm),
          durationMins: computeWalkMinutes(egressRawKm),
          instruction: `Walk ~${computeWalkMinutes(egressRawKm)} mins (${computeWalkDistanceKm(egressRawKm).toFixed(2)} km) from ${params.destinationStop.name} to your destination.`,
          landmarkCue: params.destinationStop.landmark,
        })
      : null;

  return { accessRawKm, egressRawKm, accessWalkLeg, egressWalkLeg };
}

interface ReachState {
  leg1: JourneyLeg;
  arrivalMins: number;
  fareInr: number;
  walkFromOrigin?: JourneyLeg;
}

/**
 * Meet-in-the-middle multi-modal 1-transfer and 2-transfer search across city-scale GTFS.
 */
function buildTransferOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  graph: TransitGraph;
  excluded: Set<string>;
  accessWalkLeg: JourneyLeg | null;
  egressWalkLeg: JourneyLeg | null;
  directCabFareInr: number;
  filter: RouteFilterMode;
  directRouteCodes: Set<string>;
  referenceMins: number;
}): { transfer1: JourneyOption[]; transfer2: JourneyOption[] } {
  const {
    originStop,
    destinationStop,
    graph,
    excluded,
    accessWalkLeg,
    egressWalkLeg,
    directCabFareInr,
    filter,
    directRouteCodes,
    referenceMins,
  } = params;

  const wrapWithAccessEgress = (coreLegs: JourneyLeg[]): JourneyLeg[] => {
    const legs: JourneyLeg[] = [];
    if (accessWalkLeg) legs.push(accessWalkLeg);
    legs.push(...coreLegs);
    if (egressWalkLeg) legs.push(egressWalkLeg);
    return legs;
  };

  // Seed origin anchors: primary origin stop + walkable neighbors (max 450m)
  const originSeeds: Array<{ stop: Stop; walkLeg?: JourneyLeg; walkMins: number }> = [
    { stop: originStop, walkMins: 0 },
  ];
  for (const nb of getTransferNeighbors(originStop.id, graph)) {
    const nbStop = graph.stopsById.get(nb.toStopId);
    if (!nbStop || nbStop.id === destinationStop.id) continue;
    // Only walk from origin stop if no accessWalkLeg already exists
    if (!accessWalkLeg) {
      originSeeds.push({
        stop: nbStop,
        walkMins: nb.walkMins,
        walkLeg: createWalkLeg({
          fromStopId: originStop.id,
          fromName: originStop.name,
          toStopId: nbStop.id,
          toName: nbStop.name,
          fromLatLng: { lat: originStop.lat, lng: originStop.lng },
          toLatLng: { lat: nbStop.lat, lng: nbStop.lng },
          distanceKm: nb.distanceMeters / 1000,
          durationMins: nb.walkMins,
          instruction:
            nb.guidance ??
            `Walk ~${nb.walkMins} mins (${nb.distanceMeters} m) to ${nbStop.name}.`,
          landmarkCue: nbStop.landmark,
        }),
      });
    }
  }

  // Round 1 forward scan: compute fastest & cheapest 1st-leg arrival at each reachable stop
  const fastestByStop = new Map<string, ReachState>();
  const cheapestByStop = new Map<string, ReachState>();

  const recordRound1 = (stopId: string, state: ReachState) => {
    const prevFast = fastestByStop.get(stopId);
    if (
      !prevFast ||
      state.arrivalMins < prevFast.arrivalMins ||
      (state.arrivalMins === prevFast.arrivalMins && state.fareInr < prevFast.fareInr)
    ) {
      fastestByStop.set(stopId, state);
    }

    const prevCheap = cheapestByStop.get(stopId);
    if (
      !prevCheap ||
      state.fareInr < prevCheap.fareInr ||
      (state.fareInr === prevCheap.fareInr && state.arrivalMins < prevCheap.arrivalMins)
    ) {
      cheapestByStop.set(stopId, state);
    }
  };

  for (const seed of originSeeds) {
    const rids = graph.stopToRouteIds.get(seed.stop.id) ?? [];
    for (const rid of rids) {
      if (excluded.has(rid)) continue;
      const route = graph.routesById.get(rid);
      if (!route) continue;
      const orderedStops = graph.routeStopsByRouteId.get(rid);
      if (!orderedStops) continue;

      const boardIdx = orderedStops.findIndex((rs) => rs.stop_id === seed.stop.id);
      if (boardIdx === -1) continue;

      // Scan forward
      for (let i = boardIdx + 1; i < orderedStops.length; i += 1) {
        const targetId = orderedStops[i].stop_id;
        if (targetId === originStop.id || targetId === destinationStop.id) continue;
        const leg = createTransitLeg(route, orderedStops, boardIdx, i, graph);
        recordRound1(targetId, {
          leg1: leg,
          arrivalMins: seed.walkMins + leg.durationMins,
          fareInr: leg.fareInr,
          walkFromOrigin: seed.walkLeg,
        });
      }

      // Scan backward if bidirectional
      if (route.is_bidirectional) {
        for (let i = boardIdx - 1; i >= 0; i -= 1) {
          const targetId = orderedStops[i].stop_id;
          if (targetId === originStop.id || targetId === destinationStop.id) continue;
          const leg = createTransitLeg(route, orderedStops, boardIdx, i, graph);
          recordRound1(targetId, {
            leg1: leg,
            arrivalMins: seed.walkMins + leg.durationMins,
            fareInr: leg.fareInr,
            walkFromOrigin: seed.walkLeg,
          });
        }
      }
    }
  }

  // Destination seeds (primary destination stop + walkable neighbors)
  const destSeeds: Array<{ stop: Stop; walkLeg?: JourneyLeg; walkMins: number }> = [
    { stop: destinationStop, walkMins: 0 },
  ];
  for (const nb of getTransferNeighbors(destinationStop.id, graph)) {
    const nbStop = graph.stopsById.get(nb.toStopId);
    if (!nbStop || nbStop.id === originStop.id) continue;
    if (!egressWalkLeg) {
      destSeeds.push({
        stop: nbStop,
        walkMins: nb.walkMins,
        walkLeg: createWalkLeg({
          fromStopId: nbStop.id,
          fromName: nbStop.name,
          toStopId: destinationStop.id,
          toName: destinationStop.name,
          fromLatLng: { lat: nbStop.lat, lng: nbStop.lng },
          toLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
          distanceKm: nb.distanceMeters / 1000,
          durationMins: nb.walkMins,
          instruction:
            nb.guidance ??
            `Walk ~${nb.walkMins} mins (${nb.distanceMeters} m) from ${nbStop.name} to ${destinationStop.name}.`,
          landmarkCue: destinationStop.landmark,
        }),
      });
    }
  }

  // Also capture 0-transfer routes reached via 1 short walk from origin OR to destination
  const directViaWalkBest = new Map<string, JourneyOption>();
  for (const seed of originSeeds) {
    if (!seed.walkLeg) continue;
    for (const { route, leg } of findDirectRouteMatches(
      seed.stop.id,
      destinationStop.id,
      graph,
      excluded,
    )) {
      if (directRouteCodes.has(route.code)) continue;
      const opt = applyTimeScheduleToOption(
        finalizeOption({
          id: `dw-${originStop.id}-${seed.stop.id}-${route.id}`,
          tier: 'direct',
          title: `Walk + ${route.mode === 'metro' ? 'Metro' : 'BMTC'} ${route.code}`,
          legs: wrapWithAccessEgress([seed.walkLeg, leg]),
          transferCount: 0,
          extraWaitMins: Math.ceil(route.headway_mins / 2),
          directCabFareInr,
        }),
        referenceMins,
        graph,
      );
      const prev = directViaWalkBest.get(route.code);
      if (!prev || compareWithinTier(opt, prev, filter) < 0) {
        directViaWalkBest.set(route.code, opt);
      }
    }
  }

  const bestTransfer1BySig = new Map<string, JourneyOption>();
  const considerTransfer1 = (sig: string, rawOpt: JourneyOption) => {
    const opt = applyTimeScheduleToOption(rawOpt, referenceMins, graph);
    const existing = bestTransfer1BySig.get(sig);
    if (!existing || compareWithinTier(opt, existing, filter) < 0) {
      bestTransfer1BySig.set(sig, opt);
    }
  };

  // Backward scan from destination seeds for Round 2 (1-Transfer)
  for (const dSeed of destSeeds) {
    const rids2 = graph.stopToRouteIds.get(dSeed.stop.id) ?? [];
    for (const rid2 of rids2) {
      if (excluded.has(rid2)) continue;
      const route2 = graph.routesById.get(rid2);
      if (!route2) continue;
      const orderedStops2 = graph.routeStopsByRouteId.get(rid2);
      if (!orderedStops2) continue;

      const destIdx2 = orderedStops2.findIndex((rs) => rs.stop_id === dSeed.stop.id);
      if (destIdx2 === -1) continue;

      // Also check if originStop is directly on route2 (only if dSeed has walkLeg)
      for (let bIdx = 0; bIdx < orderedStops2.length; bIdx += 1) {
        if (bIdx === destIdx2) continue;
        if (destIdx2 < bIdx && !route2.is_bidirectional) continue;

        const boardStop2Id = orderedStops2[bIdx].stop_id;
        if (boardStop2Id === originStop.id || boardStop2Id === destinationStop.id) {
          continue;
        }
        const boardStop2 = graph.stopsById.get(boardStop2Id);
        if (!boardStop2) continue;

        // Candidate transfer points arriving at boardStop2Id (direct OR via transfer walk)
        const transferArrivals: Array<{
          state: ReachState;
          hubWalk?: SpatialTransferNeighbor;
        }> = [];

        for (const state of [
          fastestByStop.get(boardStop2Id),
          cheapestByStop.get(boardStop2Id),
        ]) {
          if (state) transferArrivals.push({ state });
        }

        for (const nb of getTransferNeighbors(boardStop2Id, graph)) {
          for (const state of [
            fastestByStop.get(nb.toStopId),
            cheapestByStop.get(nb.toStopId),
          ]) {
            if (state) {
              transferArrivals.push({
                state,
                hubWalk: {
                  toStopId: boardStop2Id,
                  distanceMeters: nb.distanceMeters,
                  walkMins: nb.walkMins,
                  guidance:
                    graph.hubWalksByFromStopId
                      .get(nb.toStopId)
                      ?.find((e) => e.to_stop_id === boardStop2Id)?.guidance ??
                    nb.guidance,
                },
              });
            }
          }
        }

        if (transferArrivals.length === 0) continue;
        const baseLeg2 = createTransitLeg(route2, orderedStops2, bIdx, destIdx2, graph);

        for (const { state, hubWalk } of transferArrivals) {
          if (state.leg1.routeCode === route2.code) continue;
          if (directRouteCodes.has(route2.code) && !dSeed.walkLeg) continue;

          let leg1 = state.leg1;
          let leg2 = baseLeg2;
          const transferStop1 = graph.stopsById.get(leg1.toStopId ?? '');
          if (!transferStop1) continue;

          // Namma Metro unpaid-area Green <-> Purple <-> Yellow <-> Pink through-ticket fare
          if (!hubWalk && leg1.mode === 'metro' && leg2.mode === 'metro') {
            const combinedFare = estimateTransitFareInr(
              route2.service_tier,
              leg1.distanceKm + leg2.distanceKm,
            );
            leg1 = { ...leg1, fareInr: combinedFare };
            leg2 = {
              ...leg2,
              fareInr: 0,
              instruction: `${leg2.instruction} (Included in single Namma Metro interchange ticket).`,
            };
          }

          const coreLegs: JourneyLeg[] = [];
          if (state.walkFromOrigin) coreLegs.push(state.walkFromOrigin);
          coreLegs.push(leg1);

          let extraWaitMins = Math.ceil(route2.headway_mins / 2);
          if (hubWalk) {
            coreLegs.push(
              createWalkLeg({
                fromStopId: transferStop1.id,
                fromName: transferStop1.name,
                toStopId: boardStop2.id,
                toName: boardStop2.name,
                fromLatLng: { lat: transferStop1.lat, lng: transferStop1.lng },
                toLatLng: { lat: boardStop2.lat, lng: boardStop2.lng },
                distanceKm: hubWalk.distanceMeters / 1000,
                durationMins: hubWalk.walkMins,
                instruction:
                  hubWalk.guidance ??
                  `Walk ~${hubWalk.walkMins} mins (${hubWalk.distanceMeters} m) from ${transferStop1.name} to ${boardStop2.name}.`,
                landmarkCue: boardStop2.landmark,
              }),
            );
          } else {
            extraWaitMins += SAME_HUB_TRANSFER_WALK_MINS;
          }

          coreLegs.push(leg2);
          if (dSeed.walkLeg) coreLegs.push(dSeed.walkLeg);

          const sig = `${leg1.routeCode ?? leg1.routeId}->${route2.code}`;
          const opt = finalizeOption({
            id: `t1-${leg1.routeId}-${transferStop1.id}-${boardStop2.id}-${route2.id}`,
            tier: 'transfer_1',
            title: `${leg1.routeCode ?? 'Route'} + ${route2.code} via ${transferStop1.name}`,
            legs: wrapWithAccessEgress(coreLegs),
            transferCount: 1,
            extraWaitMins,
            directCabFareInr,
          });
          considerTransfer1(sig, opt);
        }
      }
    }
  }

  const transfer1List = [
    ...Array.from(directViaWalkBest.values()),
    ...Array.from(bestTransfer1BySig.values()),
  ]
    .sort((a, b) => compareWithinTier(a, b, filter))
    .slice(0, 6);

  // Round 3 (2-Transfer): Only execute if fewer than 3 direct+1-transfer options exist
  const transfer2List: JourneyOption[] = [];
  if (transfer1List.length + directRouteCodes.size < 3) {
    interface Round2State {
      prevState: ReachState;
      hubWalk1?: SpatialTransferNeighbor;
      leg2: JourneyLeg;
      arrivalMins: number;
      fareInr: number;
    }

    // Pick top 220 reached stops (prioritizing metro stations, interchanges, and fastest arrivals)
    const rankedStops = Array.from(fastestByStop.entries())
      .map(([sid, state]) => {
        const st = graph.stopsById.get(sid);
        const deg = (graph.stopToRouteIds.get(sid) ?? []).length;
        const score =
          state.arrivalMins -
          (st?.is_metro_interchange ? 20 : st?.is_interchange ? 10 : 0) -
          Math.min(10, deg / 50);
        return { sid, state, score };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 220);

    const round2ByStop = new Map<string, Round2State>();

    for (const { sid, state } of rankedStops) {
      const expandPoints: Array<{ boardId: string; walk?: SpatialTransferNeighbor }> = [
        { boardId: sid },
      ];
      for (const nb of getTransferNeighbors(sid, graph).slice(0, 2)) {
        expandPoints.push({ boardId: nb.toStopId, walk: nb });
      }

      for (const ep of expandPoints) {
        const rids = graph.stopToRouteIds.get(ep.boardId) ?? [];
        for (const rid of rids.slice(0, 40)) {
          if (excluded.has(rid) || rid === state.leg1.routeId) continue;
          const route = graph.routesById.get(rid);
          if (!route) continue;
          const orderedStops = graph.routeStopsByRouteId.get(rid);
          if (!orderedStops) continue;
          const bIdx = orderedStops.findIndex((rs) => rs.stop_id === ep.boardId);
          if (bIdx === -1) continue;

          const scanDirs = route.is_bidirectional ? [1, -1] : [1];
          for (const dir of scanDirs) {
            for (
              let i = bIdx + dir;
              i >= 0 && i < orderedStops.length;
              i += dir
            ) {
              const targetId = orderedStops[i].stop_id;
              if (targetId === originStop.id || targetId === sid) continue;
              const tStop = graph.stopsById.get(targetId);
              if (!tStop) continue;
              // Only record stops that are hubs/metro or connect onward
              if (!tStop.is_interchange && !tStop.is_metro_interchange && (graph.stopToRouteIds.get(targetId)?.length ?? 0) < 4) {
                continue;
              }
              const leg2 = createTransitLeg(route, orderedStops, bIdx, i, graph);
              const totalMins =
                state.arrivalMins + (ep.walk?.walkMins ?? SAME_HUB_TRANSFER_WALK_MINS) + leg2.durationMins;
              const totalFare = state.fareInr + leg2.fareInr;

              const prev = round2ByStop.get(targetId);
              if (!prev || totalMins < prev.arrivalMins) {
                round2ByStop.set(targetId, {
                  prevState: state,
                  hubWalk1: ep.walk,
                  leg2,
                  arrivalMins: totalMins,
                  fareInr: totalFare,
                });
              }
            }
          }
        }
      }
    }

    const bestT2 = new Map<string, JourneyOption>();
    for (const dSeed of destSeeds.slice(0, 2)) {
      const rids3 = graph.stopToRouteIds.get(dSeed.stop.id) ?? [];
      for (const rid3 of rids3) {
        if (excluded.has(rid3)) continue;
        const route3 = graph.routesById.get(rid3);
        if (!route3) continue;
        const orderedStops3 = graph.routeStopsByRouteId.get(rid3);
        if (!orderedStops3) continue;
        const dIdx = orderedStops3.findIndex((rs) => rs.stop_id === dSeed.stop.id);
        if (dIdx === -1) continue;

        for (let bIdx = 0; bIdx < orderedStops3.length; bIdx += 1) {
          if (bIdx === dIdx) continue;
          if (dIdx < bIdx && !route3.is_bidirectional) continue;
          const midId = orderedStops3[bIdx].stop_id;
          const r2State = round2ByStop.get(midId);
          if (!r2State) continue;
          if (
            route3.code === r2State.leg2.routeCode ||
            route3.code === r2State.prevState.leg1.routeCode
          ) {
            continue;
          }

          const leg3 = createTransitLeg(route3, orderedStops3, bIdx, dIdx, graph);
          const coreLegs: JourneyLeg[] = [];
          if (r2State.prevState.walkFromOrigin) {
            coreLegs.push(r2State.prevState.walkFromOrigin);
          }
          coreLegs.push(r2State.prevState.leg1);
          if (r2State.hubWalk1) {
            const sA = graph.stopsById.get(r2State.prevState.leg1.toStopId ?? '')!;
            const sB = graph.stopsById.get(r2State.hubWalk1.toStopId)!;
            coreLegs.push(
              createWalkLeg({
                fromStopId: sA.id,
                fromName: sA.name,
                toStopId: sB.id,
                toName: sB.name,
                fromLatLng: { lat: sA.lat, lng: sA.lng },
                toLatLng: { lat: sB.lat, lng: sB.lng },
                distanceKm: r2State.hubWalk1.distanceMeters / 1000,
                durationMins: r2State.hubWalk1.walkMins,
                instruction:
                  r2State.hubWalk1.guidance ??
                  `Walk ~${r2State.hubWalk1.walkMins} mins to ${sB.name}.`,
                landmarkCue: sB.landmark,
              }),
            );
          }
          coreLegs.push(r2State.leg2, leg3);
          if (dSeed.walkLeg) coreLegs.push(dSeed.walkLeg);

          const sig = `${r2State.prevState.leg1.routeCode}->${r2State.leg2.routeCode}->${route3.code}`;
          const opt = applyTimeScheduleToOption(
            finalizeOption({
              id: `t2-${r2State.prevState.leg1.routeId}-${r2State.leg2.routeId}-${route3.id}-${midId}`,
              tier: 'transfer_2',
              title: `${r2State.prevState.leg1.routeCode} + ${r2State.leg2.routeCode} + ${route3.code}`,
              legs: wrapWithAccessEgress(coreLegs),
              transferCount: 2,
              extraWaitMins:
                Math.ceil(r2State.leg2.headwayMins ? r2State.leg2.headwayMins / 2 : 5) +
                Math.ceil(route3.headway_mins / 2),
              directCabFareInr,
            }),
            referenceMins,
            graph,
          );

          const existing = bestT2.get(sig);
          if (!existing || compareWithinTier(opt, existing, filter) < 0) {
            bestT2.set(sig, opt);
          }
        }
      }
    }

    transfer2List.push(
      ...Array.from(bestT2.values())
        .sort((a, b) => compareWithinTier(a, b, filter))
        .slice(0, 3),
    );
  }

  return { transfer1: transfer1List, transfer2: transfer2List };
}

function buildSmartHybridOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  accessRawKm: number;
  egressRawKm: number;
  egressWalkLeg: JourneyLeg | null;
  graph: TransitGraph;
  excluded: Set<string>;
  directCabFareInr: number;
  tier1And2Options: JourneyOption[];
  filter: RouteFilterMode;
}): JourneyOption[] {
  const {
    originStop,
    destinationStop,
    originPoint,
    destinationPoint,
    accessRawKm,
    egressRawKm,
    egressWalkLeg,
    graph,
    excluded,
    directCabFareInr,
    tier1And2Options,
    filter,
  } = params;

  const hybrids: JourneyOption[] = [];

  // Trigger A: First/last mile > 1.0 km from nearest transit stop
  const needsOriginConnector = accessRawKm > 1.0 && Boolean(originPoint);
  const needsDestConnector = egressRawKm > 1.0 && Boolean(destinationPoint);

  if ((needsOriginConnector || needsDestConnector) && tier1And2Options.length > 0) {
    const baseOption = tier1And2Options[0];
    const coreLegs = baseOption.legs.filter((leg) => {
      if (leg.mode !== 'walk') return true;
      if (needsOriginConnector && leg.fromName === 'Your Location') return false;
      if (needsDestConnector && leg.toName === 'Destination') return false;
      return true;
    });

    const newLegs: JourneyLeg[] = [];
    const reasons: string[] = [];

    if (needsOriginConnector && originPoint) {
      const roadKm = computeWalkDistanceKm(accessRawKm);
      newLegs.push(
        createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromName: 'Your Location',
          toStopId: originStop.id,
          toName: originStop.name,
          fromLatLng: originPoint,
          toLatLng: { lat: originStop.lat, lng: originStop.lng },
          distanceKm: roadKm,
          durationMins: Math.max(4, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a Rapido Bike-Taxi (${roadKm.toFixed(1)} km) to ${originStop.name} because the stop is >1.0 km away.`,
          landmarkCue: originStop.landmark,
        }),
      );
      reasons.push(
        `${originStop.name} is ${accessRawKm.toFixed(1)} km (>1.0 km) from your start point`,
      );
    }

    newLegs.push(...coreLegs);

    if (needsDestConnector && destinationPoint) {
      const roadKm = computeWalkDistanceKm(egressRawKm);
      newLegs.push(
        createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromStopId: destinationStop.id,
          fromName: destinationStop.name,
          toName: 'Destination',
          fromLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
          toLatLng: destinationPoint,
          distanceKm: roadKm,
          durationMins: Math.max(4, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a Rapido Bike-Taxi (${roadKm.toFixed(1)} km) from ${destinationStop.name} to your destination.`,
          landmarkCue: destinationStop.landmark,
        }),
      );
      reasons.push(
        `Destination is ${egressRawKm.toFixed(1)} km (>1.0 km) from ${destinationStop.name}`,
      );
    }

    hybrids.push(
      finalizeOption({
        id: `hybrid-mile-${baseOption.id}`,
        tier: 'smart_hybrid',
        title: `Smart Hybrid: Connector + ${getPrimaryRouteCode(baseOption)}`,
        legs: newLegs,
        transferCount: baseOption.transferCount,
        directCabFareInr,
        connectorReason: `${reasons.join('; ')} — pairs a quick first/last-mile ride with affordable trunk transit.`,
      }),
    );
  }

  // Trigger B: Replaces >= 2 messy transfers or 0 Tier 1/2 routes via trunk connector
  if (tier1And2Options.length === 0) {
    const candidateHubs = queryStopsWithinRadius(originStop, 10, graph)
      .filter((item) => item.stop.id !== originStop.id && item.stop.id !== destinationStop.id)
      .slice(0, 60);

    for (const { stop: hubStop, rawKm } of candidateHubs) {
      const trunkMatches = findDirectRouteMatches(
        hubStop.id,
        destinationStop.id,
        graph,
        excluded,
      );
      if (trunkMatches.length === 0) continue;

      for (const { route, leg } of trunkMatches.slice(0, 2)) {
        const startPoint = originPoint ?? { lat: originStop.lat, lng: originStop.lng };
        const effectiveRawKm = originPoint
          ? haversineDistanceKm(originPoint, hubStop)
          : rawKm;
        const roadKm = computeWalkDistanceKm(effectiveRawKm);

        const connectorLeg = createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromStopId: originPoint ? undefined : originStop.id,
          fromName: originPoint ? 'Your Location' : originStop.name,
          toStopId: hubStop.id,
          toName: hubStop.name,
          fromLatLng: startPoint,
          toLatLng: { lat: hubStop.lat, lng: hubStop.lng },
          distanceKm: roadKm,
          durationMins: Math.max(4, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a short Rapido Bike-Taxi (${roadKm.toFixed(1)} km) to ${hubStop.name} to catch ${route.code}.`,
          landmarkCue: hubStop.landmark,
        });

        const legs: JourneyLeg[] = [connectorLeg, leg];
        if (egressRawKm > 1.0 && destinationPoint) {
          const egressRoadKm = computeWalkDistanceKm(egressRawKm);
          legs.push(
            createConnectorLeg({
              providerName: 'Rapido Bike-Taxi',
              fromStopId: destinationStop.id,
              fromName: destinationStop.name,
              toName: 'Destination',
              fromLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
              toLatLng: destinationPoint,
              distanceKm: egressRoadKm,
              durationMins: Math.max(3, Math.round(egressRoadKm * 2.2)),
              fareInr: estimateRapidoBikeFareInr(egressRoadKm),
              instruction: `Take a short Rapido Bike-Taxi (${egressRoadKm.toFixed(1)} km) from ${destinationStop.name} to your destination.`,
              landmarkCue: destinationStop.landmark,
            }),
          );
        } else if (egressWalkLeg) {
          legs.push(egressWalkLeg);
        }

        hybrids.push(
          finalizeOption({
            id: `hybrid-trunk-${originStop.id}-${hubStop.id}-${route.id}`,
            tier: 'smart_hybrid',
            title: `Smart Hybrid: Connector to ${hubStop.name} + ${route.code}`,
            legs,
            transferCount: 1,
            extraWaitMins: Math.ceil(route.headway_mins / 2),
            directCabFareInr,
            connectorReason: `Avoids multi-transfer detour by connecting to ${hubStop.name} (${route.code}).`,
          }),
        );
      }

      if (hybrids.length >= 3) break;
    }
  }

  return hybrids.sort((a, b) => compareWithinTier(a, b, filter)).slice(0, 2);
}

function buildFallbackOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  roadDistanceKm: number;
  directCabFareInr: number;
}): JourneyOption[] {
  const {
    originStop,
    destinationStop,
    originPoint,
    destinationPoint,
    roadDistanceKm,
    directCabFareInr,
  } = params;

  const fromLatLng = originPoint ?? { lat: originStop.lat, lng: originStop.lng };
  const toLatLng = destinationPoint ?? {
    lat: destinationStop.lat,
    lng: destinationStop.lng,
  };
  const fromName = originPoint ? 'Your Location' : originStop.name;
  const toName = destinationPoint ? 'Destination' : destinationStop.name;

  const autoFare = estimateRtaAutoMeterFareInr(roadDistanceKm);
  const rapidoFare = estimateRapidoBikeFareInr(roadDistanceKm);
  const uberFare = directCabFareInr;

  const autoOption = finalizeOption({
    id: `fallback-rta-auto-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Bengaluru RTA Meter Auto (Fair-Fare Baseline)',
    legs: [
      createConnectorLeg({
        providerName: 'Bengaluru RTA Meter Auto',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(5, Math.round(roadDistanceKm * 3.0)),
        fareInr: autoFare,
        instruction: `Official Bengaluru RTA Meter Auto estimate (₹36 first 2 km + ₹18/km for ${roadDistanceKm.toFixed(1)} km). Insist on meter.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  const rapidoOption = finalizeOption({
    id: `fallback-rapido-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Rapido Bike-Taxi (Point-to-Point Estimate)',
    legs: [
      createConnectorLeg({
        providerName: 'Rapido Bike-Taxi',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(4, Math.round(roadDistanceKm * 2.2)),
        fareInr: rapidoFare,
        instruction: `Estimated Rapido Bike-Taxi fare for ${roadDistanceKm.toFixed(1)} km point-to-point ride.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  const uberOption = finalizeOption({
    id: `fallback-uber-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Uber Go Cab (Point-to-Point Estimate)',
    legs: [
      createConnectorLeg({
        providerName: 'Uber Go',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(6, Math.round(roadDistanceKm * 3.2)),
        fareInr: uberFare,
        instruction: `Estimated Uber Go cab fare for ${roadDistanceKm.toFixed(1)} km point-to-point ride.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  return [autoOption, rapidoOption, uberOption];
}

/**
 * Plans public-transport-first multi-modal journeys across Bengaluru (0, 1, and 2 transfers).
 */
export function planJourneys(params: PlanJourneysParams): JourneySearchResult {
  const { graph } = params;
  const excluded = new Set(params.excludeRouteIds ?? []);

  let originStop: Stop | null = params.originStopId
    ? (graph.stopsById.get(params.originStopId) ?? null)
    : null;

  if (!originStop && params.originPoint && isValidLatLng(params.originPoint.lat, params.originPoint.lng)) {
    originStop = findNearbyStops(params.originPoint, graph, 1)[0]?.stop ?? null;
  }

  let destinationStop: Stop | null = params.destinationStopId
    ? (graph.stopsById.get(params.destinationStopId) ?? null)
    : null;

  if (
    !destinationStop &&
    params.destinationPoint &&
    isValidLatLng(params.destinationPoint.lat, params.destinationPoint.lng)
  ) {
    destinationStop =
      findNearbyStops(params.destinationPoint, graph, 1)[0]?.stop ?? null;
  }

  if (
    !originStop ||
    !destinationStop ||
    (originStop.id === destinationStop.id &&
      !params.originPoint &&
      !params.destinationPoint)
  ) {
    return {
      originStop,
      destinationStop,
      primaryOptions: [],
      fallbackOptions: [],
    };
  }

  const startCoord = params.originPoint ?? {
    lat: originStop.lat,
    lng: originStop.lng,
  };
  const endCoord = params.destinationPoint ?? {
    lat: destinationStop.lat,
    lng: destinationStop.lng,
  };
  const rawDistanceKm = haversineDistanceKm(startCoord, endCoord);
  const roadDistanceKm = Math.max(1.0, computeWalkDistanceKm(rawDistanceKm));
  const directCabFareInr = estimateUberCabFareInr(roadDistanceKm);

  const referenceMins =
    typeof params.departureMins === 'number' && Number.isFinite(params.departureMins)
      ? ((Math.round(params.departureMins) % 1440) + 1440) % 1440
      : getCurrentBengaluruMinutes();

  const { accessRawKm, egressRawKm, accessWalkLeg, egressWalkLeg } =
    resolveEndpointWalks({
      originStop,
      destinationStop,
      originPoint: params.originPoint,
      destinationPoint: params.destinationPoint,
    });

  // Tier 1: Direct Bus / Metro routes (exact endpoints + walkable sibling stops within 1 km)
  const bestDirectByCode = new Map<string, JourneyOption>();

  const considerDirectCandidate = (optRaw: JourneyOption) => {
    const opt = applyTimeScheduleToOption(optRaw, referenceMins, graph);
    const code = getPrimaryRouteCode(opt);
    const prev = bestDirectByCode.get(code);
    if (!prev) {
      bestDirectByCode.set(code, opt);
      return;
    }

    const statusDiff =
      getServiceStatusRank(opt.serviceStatus) -
      getServiceStatusRank(prev.serviceStatus);
    if (statusDiff < 0) {
      bestDirectByCode.set(code, opt);
      return;
    }
    if (statusDiff > 0) return;

    const walkDist = (o: JourneyOption) =>
      o.legs
        .filter((l) => l.mode === 'walk')
        .reduce((sum, l) => sum + l.distanceKm, 0);
    const optWalk = walkDist(opt);
    const prevWalk = walkDist(prev);
    // Keep exact-stop match ahead of sibling-stop walk when both are equally active
    if (optWalk + 0.15 < prevWalk) {
      bestDirectByCode.set(code, opt);
      return;
    }
    if (prevWalk + 0.15 < optWalk) return;

    const cmp = compareWithinTier(opt, prev, params.filter);
    if (cmp < 0) {
      bestDirectByCode.set(code, opt);
      return;
    }
    if (cmp === 0) {
      const stopCount = (o: JourneyOption) =>
        o.legs.reduce((sum, l) => sum + l.intermediateStops.length, 0);
      if (stopCount(opt) > stopCount(prev)) {
        bestDirectByCode.set(code, opt);
      }
    }
  };

  const exactDirectMatches = findDirectRouteMatches(
    originStop.id,
    destinationStop.id,
    graph,
    excluded,
  );
  for (const { route, leg } of exactDirectMatches) {
    const legs: JourneyLeg[] = [];
    if (accessWalkLeg) legs.push(accessWalkLeg);
    legs.push(leg);
    if (egressWalkLeg) legs.push(egressWalkLeg);

    considerDirectCandidate(
      finalizeOption({
        id: `direct-${route.id}-${originStop.id}-${destinationStop.id}`,
        tier: 'direct',
        title: `Direct ${route.mode === 'metro' ? 'Namma Metro' : 'BMTC'} ${route.code}`,
        legs,
        transferCount: 0,
        directCabFareInr,
      }),
    );
  }

  // Also check walkable sibling stops around origin (<= 0.85 km) and destination (<= 1.05 km)
  // so buses stopping at nearby sister bays (e.g. Police Station / NES / Mother Dairy Cross) show up cleanly
  if (originStop.id !== destinationStop.id) {
    const originCluster = findNearbyStops(startCoord, graph, 8)
      .filter((n) => n.rawKm <= 0.9 && n.stop.id !== destinationStop.id)
      .map((n) => n.stop);
    if (!originCluster.some((s) => s.id === originStop.id)) {
      originCluster.unshift(originStop);
    }

    const destCluster = findNearbyStops(endCoord, graph, 20)
      .filter((n) => n.rawKm <= 1.25 && n.stop.id !== originStop.id)
      .map((n) => n.stop);
    if (!destCluster.some((s) => s.id === destinationStop.id)) {
      destCluster.unshift(destinationStop);
    }

    for (const altOrig of originCluster) {
      for (const altDest of destCluster) {
        if (altOrig.id === originStop.id && altDest.id === destinationStop.id) continue;
        if (altOrig.id === altDest.id) continue;

        const origWalkRawKm =
          altOrig.id === originStop.id
            ? accessRawKm
            : haversineDistanceKm(startCoord, altOrig);
        const destWalkRawKm =
          altDest.id === destinationStop.id
            ? egressRawKm
            : haversineDistanceKm(altDest, endCoord);
        if (origWalkRawKm + destWalkRawKm > 1.4) continue;

        const siblingMatches = findDirectRouteMatches(
          altOrig.id,
          altDest.id,
          graph,
          excluded,
        );
        for (const { route, leg } of siblingMatches) {
          const legs: JourneyLeg[] = [];
          if (origWalkRawKm > 0.03) {
            if (altOrig.id === originStop.id && accessWalkLeg) {
              legs.push(accessWalkLeg);
            } else {
              const distKm = computeWalkDistanceKm(origWalkRawKm);
              const mins = computeWalkMinutes(origWalkRawKm);
              legs.push(
                createWalkLeg({
                  fromStopId: params.originPoint ? undefined : originStop.id,
                  fromName: params.originPoint ? 'Your Location' : originStop.name,
                  toStopId: altOrig.id,
                  toName: altOrig.name,
                  fromLatLng: startCoord,
                  toLatLng: { lat: altOrig.lat, lng: altOrig.lng },
                  distanceKm: distKm,
                  durationMins: mins,
                  instruction: `Walk ~${mins} mins (${distKm.toFixed(2)} km) to ${altOrig.name}.`,
                  landmarkCue: altOrig.landmark,
                }),
              );
            }
          }
          legs.push(leg);
          if (destWalkRawKm > 0.03) {
            if (altDest.id === destinationStop.id && egressWalkLeg) {
              legs.push(egressWalkLeg);
            } else {
              const distKm = computeWalkDistanceKm(destWalkRawKm);
              const mins = computeWalkMinutes(destWalkRawKm);
              legs.push(
                createWalkLeg({
                  fromStopId: altDest.id,
                  fromName: altDest.name,
                  toStopId: params.destinationPoint ? undefined : destinationStop.id,
                  toName: params.destinationPoint ? 'Destination' : destinationStop.name,
                  fromLatLng: { lat: altDest.lat, lng: altDest.lng },
                  toLatLng: endCoord,
                  distanceKm: distKm,
                  durationMins: mins,
                  instruction: `Walk ~${mins} mins (${distKm.toFixed(2)} km) from ${altDest.name} to ${params.destinationPoint ? 'your destination' : destinationStop.name}.`,
                  landmarkCue: destinationStop.landmark,
                }),
              );
            }
          }

          considerDirectCandidate(
            finalizeOption({
              id: `direct-sib-${route.id}-${altOrig.id}-${altDest.id}`,
              tier: 'direct',
              title:
                altDest.id !== destinationStop.id
                  ? `Direct ${route.mode === 'metro' ? 'Metro' : 'BMTC'} ${route.code} via ${altDest.name}`
                  : `Direct ${route.mode === 'metro' ? 'Metro' : 'BMTC'} ${route.code}`,
              legs,
              transferCount: 0,
              directCabFareInr,
            }),
          );
        }
      }
    }
  }

  const allDirectSorted = Array.from(bestDirectByCode.values()).sort((a, b) =>
    compareWithinTier(a, b, params.filter),
  );
  const activeDirects = allDirectSorted.filter(
    (o) => o.serviceStatus !== 'after_hours',
  );
  // If >= 2 active direct buses/metro are running right now, show active routes cleanly instead of cluttering with next-day morning buses
  const directOptions = (
    activeDirects.length >= 2 ? activeDirects : allDirectSorted
  ).slice(0, 12);
  const directRouteCodes = new Set(directOptions.map((o) => getPrimaryRouteCode(o)));

  const fastestActiveDirectMins =
    activeDirects.length > 0
      ? Math.min(...activeDirects.map((o) => o.totalDurationMins))
      : null;

  // Tier 2 & 3: 1-Transfer & 2-Transfer routes (meet-in-the-middle RAPTOR)
  const { transfer1: rawTransfer1, transfer2: rawTransfer2 } =
    originStop.id !== destinationStop.id
      ? buildTransferOptions({
          originStop,
          destinationStop,
          graph,
          excluded,
          accessWalkLeg,
          egressWalkLeg,
          directCabFareInr,
          filter: params.filter,
          directRouteCodes,
          referenceMins,
        })
      : { transfer1: [], transfer2: [] };

  const transferCapMins =
    fastestActiveDirectMins !== null
      ? Math.max(55, Math.round(fastestActiveDirectMins * 2.1))
      : Infinity;
  const transfer1Options = rawTransfer1.filter(
    (o) =>
      o.totalDurationMins <= transferCapMins &&
      (activeDirects.length < 2 || o.serviceStatus !== 'after_hours'),
  );
  const transfer2Options = rawTransfer2.filter(
    (o) =>
      o.totalDurationMins <= transferCapMins &&
      (activeDirects.length < 2 || o.serviceStatus !== 'after_hours'),
  );

  const tier1And2 = [...directOptions, ...transfer1Options, ...transfer2Options];

  // Tier 4: Smart Hybrid (First/Last-Mile Connectors)
  const smartHybridOptions = buildSmartHybridOptions({
    originStop,
    destinationStop,
    originPoint: params.originPoint,
    destinationPoint: params.destinationPoint,
    accessRawKm,
    egressRawKm,
    egressWalkLeg,
    graph,
    excluded,
    directCabFareInr,
    tier1And2Options: tier1And2,
    filter: params.filter,
  }).map((opt) => applyTimeScheduleToOption(opt, referenceMins, graph));

  const scheduledPrimary = sortPrimaryOptions(
    [...tier1And2, ...smartHybridOptions],
    params.filter,
  );

  // Tier 5: Secondary Fair-Fare Fallback
  const fallbackOptions = buildFallbackOptions({
    originStop,
    destinationStop,
    originPoint: params.originPoint,
    destinationPoint: params.destinationPoint,
    roadDistanceKm,
    directCabFareInr,
  });

  const scheduledFallback = fallbackOptions.map((option) =>
    applyTimeScheduleToOption(option, referenceMins, graph),
  );

  return {
    originStop,
    destinationStop,
    primaryOptions: scheduledPrimary,
    fallbackOptions: scheduledFallback,
  };
}

function getSynthesizedStartTimes(route: Route): number[] {
  const start = route.mode === 'metro' ? 300 : 330; // 05:00 Metro / 05:30 BMTC
  const end = route.mode === 'metro' ? 1385 : 1350; // 23:05 Metro / 22:30 BMTC
  const headway = Math.max(5, route.headway_mins || 15);
  const times: number[] = [];
  for (let t = start; t <= end; t += headway) {
    times.push(t);
  }
  return times;
}

function computeStopDepartureWindow(
  route: Route,
  boardOffsetMins: number,
  cursorMins: number,
): {
  nextDepartureMins: number;
  waitMins: number;
  nextDepartures: string[];
  serviceStatus: 'operating' | 'last_bus' | 'after_hours';
} {
  const baseStarts =
    route.departure_mins && route.departure_mins.length > 0
      ? route.departure_mins
      : getSynthesizedStartTimes(route);

  const uniqueStopDeps = Array.from(
    new Set(
      baseStarts.map(
        (m) => ((Math.round(m + boardOffsetMins) % 1440) + 1440) % 1440,
      ),
    ),
  ).sort((a, b) => a - b);

  if (uniqueStopDeps.length === 0) {
    return {
      nextDepartureMins: cursorMins,
      waitMins: Math.max(1, Math.round((route.headway_mins || 12) / 2)),
      nextDepartures: [formatMinutes12h(cursorMins)],
      serviceStatus: 'operating',
    };
  }

  const todayUpcoming = uniqueStopDeps.filter((d) => d >= cursorMins);
  let nextDepartureMins: number;
  let waitMins: number;
  let isNextDay = false;

  if (todayUpcoming.length > 0) {
    nextDepartureMins = todayUpcoming[0];
    waitMins = nextDepartureMins - cursorMins;
  } else {
    nextDepartureMins = uniqueStopDeps[0];
    waitMins = 1440 - cursorMins + nextDepartureMins;
    isNextDay = true;
  }

  const serviceStatus: 'operating' | 'last_bus' | 'after_hours' =
    isNextDay ||
    waitMins > 90 ||
    ((cursorMins >= 1380 || cursorMins < 300) && waitMins > 45)
      ? 'after_hours'
      : todayUpcoming.length <= 2
        ? 'last_bus'
        : 'operating';

  const upcomingPreview = [
    ...todayUpcoming.slice(0, 3),
    ...uniqueStopDeps.slice(0, Math.max(0, 3 - todayUpcoming.length)),
  ];

  return {
    nextDepartureMins,
    waitMins,
    nextDepartures: upcomingPreview.map((m) => formatMinutes12h(m)),
    serviceStatus,
  };
}

function resolveLegBoardOffsetMins(
  leg: JourneyLeg,
  graph: TransitGraph,
): number {
  if (!leg.routeId || !leg.fromStopId) return 0;
  const ordered = graph.routeStopsByRouteId.get(leg.routeId);
  if (!ordered || ordered.length === 0) return 0;

  const boardIdx = ordered.findIndex((rs) => rs.stop_id === leg.fromStopId);
  if (boardIdx === -1) return 0;

  const alightIdx = leg.toStopId
    ? ordered.findIndex((rs) => rs.stop_id === leg.toStopId)
    : -1;
  const isReverse = alightIdx !== -1 && alightIdx < boardIdx;

  if (!isReverse) {
    return ordered[boardIdx].mins_from_start;
  }

  const totalRouteMins = ordered[ordered.length - 1]?.mins_from_start ?? 0;
  return Math.max(0, totalRouteMins - ordered[boardIdx].mins_from_start);
}

/**
 * Annotates every leg and overall JourneyOption with real GTFS departure/arrival times
 * starting from `startMins` (minutes from midnight IST).
 */
export function applyTimeScheduleToOption(
  option: JourneyOption,
  startMins: number,
  graph: TransitGraph,
): JourneyOption {
  let cursorMins = startMins;
  let hasTransitLeg = false;
  let hasAfterHours = false;
  let hasLastBus = false;
  let firstTransitDepartMins: number | undefined;
  let firstTransitWaitMins: number | undefined;

  const scheduledLegs: JourneyLeg[] = option.legs.map((leg, idx) => {
    if (leg.mode === 'walk' || leg.mode === 'connector') {
      const departMins = cursorMins;
      const arriveMins = departMins + Math.max(1, leg.durationMins);
      cursorMins = arriveMins;
      return {
        ...leg,
        waitMins: 0,
        departAtLabel: formatMinutes12h(departMins),
        arriveAtLabel: formatMinutes12h(arriveMins),
        serviceStatus: 'operating',
      };
    }

    hasTransitLeg = true;
    const prevLeg = idx > 0 ? option.legs[idx - 1] : undefined;
    const transferBuffer =
      prevLeg && (prevLeg.mode === 'bus' || prevLeg.mode === 'metro')
        ? SAME_HUB_TRANSFER_WALK_MINS
        : 0;
    const readyToBoardMins = (cursorMins + transferBuffer) % 1440;

    const route = leg.routeId ? graph.routesById.get(leg.routeId) : undefined;
    if (!route) {
      const departMins = readyToBoardMins;
      const arriveMins = departMins + leg.durationMins;
      cursorMins = arriveMins;
      return {
        ...leg,
        waitMins: 0,
        departAtLabel: formatMinutes12h(departMins),
        arriveAtLabel: formatMinutes12h(arriveMins),
        serviceStatus: 'operating',
      };
    }

    const offsetMins = resolveLegBoardOffsetMins(leg, graph);
    const schedule = computeStopDepartureWindow(
      route,
      offsetMins,
      readyToBoardMins,
    );

    if (firstTransitDepartMins === undefined) {
      firstTransitDepartMins = schedule.nextDepartureMins;
      firstTransitWaitMins = schedule.waitMins;
    }

    if (schedule.serviceStatus === 'after_hours') hasAfterHours = true;
    if (schedule.serviceStatus === 'last_bus') hasLastBus = true;

    const rideArriveMins = readyToBoardMins + schedule.waitMins + leg.durationMins;
    cursorMins = rideArriveMins;

    return {
      ...leg,
      waitMins: schedule.waitMins,
      departAtLabel: formatMinutes12h(schedule.nextDepartureMins),
      arriveAtLabel: formatMinutes12h(rideArriveMins),
      nextDepartures: schedule.nextDepartures,
      serviceStatus: schedule.serviceStatus,
    };
  });

  const serviceStatus: 'operating' | 'last_bus' | 'after_hours' = !hasTransitLeg
    ? 'operating'
    : hasAfterHours
      ? 'after_hours'
      : hasLastBus
        ? 'last_bus'
        : 'operating';

  const departAtLabel =
    scheduledLegs[0]?.departAtLabel ?? formatMinutes12h(startMins);
  const arriveAtLabel =
    scheduledLegs[scheduledLegs.length - 1]?.arriveAtLabel ??
    formatMinutes12h(cursorMins);

  return {
    ...option,
    legs: scheduledLegs,
    departAtLabel,
    arriveAtLabel,
    nextDepartureInMins:
      firstTransitWaitMins ?? (option.tier === 'fallback' ? 2 : 0),
    serviceStatus,
  };
}

/**
 * Returns upcoming scheduled Bus/Metro departures passing through `stopId` around `departureMins`.
 */
export function getUpcomingStopDepartures(
  stopId: string,
  departureMins: number | undefined,
  graph: TransitGraph,
  limit = 10,
): StopDepartureSchedule[] {
  const referenceMins =
    typeof departureMins === 'number' && Number.isFinite(departureMins)
      ? ((Math.round(departureMins) % 1440) + 1440) % 1440
      : getCurrentBengaluruMinutes();

  const routeIds = graph.stopToRouteIds.get(stopId) ?? [];
  const items: StopDepartureSchedule[] = [];

  for (const routeId of routeIds) {
    const route = graph.routesById.get(routeId);
    const ordered = graph.routeStopsByRouteId.get(routeId);
    if (!route || !ordered || ordered.length < 2) continue;

    const idx = ordered.findIndex((rs) => rs.stop_id === stopId);
    if (idx === -1) continue;

    // Can board forward if not the final terminus, or reverse if bidirectional and not index 0
    const canBoardForward = idx < ordered.length - 1;
    const canBoardReverse = route.is_bidirectional && idx > 0;
    if (!canBoardForward && !canBoardReverse) continue;

    const offsetMins = canBoardForward
      ? ordered[idx].mins_from_start
      : Math.max(
          0,
          (ordered[ordered.length - 1]?.mins_from_start ?? 0) -
            ordered[idx].mins_from_start,
        );

    const terminalStopId = canBoardForward
      ? ordered[ordered.length - 1].stop_id
      : ordered[0].stop_id;
    const terminalStop = graph.stopsById.get(terminalStopId);

    const schedule = computeStopDepartureWindow(route, offsetMins, referenceMins);

    items.push({
      routeId: route.id,
      routeCode: route.code,
      routeName: route.name,
      mode: route.mode,
      serviceTier: route.service_tier,
      colorHex: route.color_hex,
      destinationName: terminalStop?.name ?? route.name,
      nextDepartures: schedule.nextDepartures,
      waitMins: schedule.waitMins,
      serviceStatus: schedule.serviceStatus,
    });
  }

  const bestByRoute = new Map<string, StopDepartureSchedule>();
  for (const item of items) {
    const key = `${item.mode}:${item.routeCode}`;
    const existing = bestByRoute.get(key);
    if (!existing || item.waitMins < existing.waitMins) {
      bestByRoute.set(key, item);
    }
  }

  return Array.from(bestByRoute.values())
    .sort((a, b) => {
      if (a.mode !== b.mode) return a.mode === 'metro' ? -1 : 1;
      return a.waitMins - b.waitMins;
    })
    .slice(0, limit);
}

/**
 * Generates plain-English turn-by-turn Co-Pilot steps with landmark and alighting cues.
 */
export function buildCoPilotSteps(
  option: JourneyOption,
  graph: TransitGraph,
): CoPilotStep[] {
  const steps: CoPilotStep[] = [];

  option.legs.forEach((leg, legIndex) => {
    const fromStop = leg.fromStopId ? graph.stopsById.get(leg.fromStopId) : undefined;
    const toStop = leg.toStopId ? graph.stopsById.get(leg.toStopId) : undefined;

    if (leg.mode === 'walk') {
      const hubEdge =
        leg.fromStopId && leg.toStopId
          ? (graph.hubWalksByFromStopId.get(leg.fromStopId) ?? []).find(
              (edge) => edge.to_stop_id === leg.toStopId,
            )
          : undefined;
      const isTransferWalk =
        Boolean(hubEdge) ||
        (legIndex > 0 && legIndex < option.legs.length - 1);

      steps.push({
        id: `${option.id}-leg-${legIndex}-walk`,
        legIndex,
        stopId: leg.toStopId ?? leg.fromStopId,
        mode: 'walk',
        kind: isTransferWalk ? 'transfer' : 'walk',
        title: isTransferWalk
          ? `Transfer Walk: ${leg.fromName} to ${leg.toName}`
          : `Walk to ${leg.toName}`,
        instruction: hubEdge ? hubEdge.guidance : leg.instruction,
        landmark: toStop?.landmark ?? leg.landmarkCue,
        durationMins: leg.durationMins,
        colorHex: leg.colorHex,
      });
      return;
    }

    if (leg.mode === 'connector') {
      steps.push({
        id: `${option.id}-leg-${legIndex}-connector`,
        legIndex,
        stopId: leg.toStopId ?? leg.fromStopId,
        mode: 'connector',
        kind: 'connector',
        title: `${leg.providerName ?? 'Connector'}: ${leg.fromName} to ${leg.toName}`,
        instruction: leg.instruction,
        landmark: toStop?.landmark ?? fromStop?.landmark ?? leg.landmarkCue,
        durationMins: leg.durationMins,
        colorHex: leg.colorHex,
      });
      return;
    }

    const totalStops = leg.intermediateStops.length + 1;
    const modeLabel = leg.mode === 'metro' ? 'Namma Metro' : 'BMTC';

    steps.push({
      id: `${option.id}-leg-${legIndex}-board`,
      legIndex,
      stopId: leg.fromStopId,
      mode: leg.mode,
      kind: 'board',
      title: `Board ${modeLabel} ${leg.routeCode ?? ''}`.trim(),
      instruction: `Board ${leg.routeCode ?? modeLabel} at ${leg.fromName} towards ${leg.toName}${leg.headwayMins ? ` (every ~${leg.headwayMins} mins)` : ''}.`,
      landmark: fromStop?.landmark ?? leg.landmarkCue,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    steps.push({
      id: `${option.id}-leg-${legIndex}-ride`,
      legIndex,
      stopId: leg.fromStopId,
      mode: leg.mode,
      kind: 'ride',
      title: `Ride ${totalStops} ${totalStops === 1 ? 'stop' : 'stops'} to ${leg.toName}`,
      instruction:
        leg.intermediateStops.length > 0
          ? `Stay onboard for ${totalStops} stops (~${leg.durationMins} mins), passing ${leg.intermediateStops.map((s) => s.name).join(', ')}.`
          : `Stay onboard for 1 stop (~${leg.durationMins} mins) directly to ${leg.toName}.`,
      durationMins: leg.durationMins,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    if (leg.intermediateStops.length >= 2) {
      const countdownStop =
        leg.intermediateStops[leg.intermediateStops.length - 2];
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: countdownStop.id,
        mode: leg.mode,
        kind: 'countdown',
        title: '2 stops before alighting',
        instruction: `2 stops before alighting: Watch for ${countdownStop.name} (${countdownStop.landmark}) and move near the exit for ${leg.toName}.`,
        landmark: countdownStop.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    } else if (leg.intermediateStops.length === 1) {
      const countdownStop = leg.intermediateStops[0];
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: countdownStop.id,
        mode: leg.mode,
        kind: 'countdown',
        title: '1 stop before alighting',
        instruction: `1 stop before alighting: After ${countdownStop.name} (${countdownStop.landmark}), get ready to exit at ${leg.toName}.`,
        landmark: countdownStop.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    } else {
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: leg.toStopId,
        mode: leg.mode,
        kind: 'countdown',
        title: 'Next stop is your destination',
        instruction: `Next stop is ${leg.toName} — prepare to alight shortly after boarding.`,
        landmark: toStop?.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    }

    steps.push({
      id: `${option.id}-leg-${legIndex}-alight`,
      legIndex,
      stopId: leg.toStopId,
      mode: leg.mode,
      kind: 'alight',
      title: `Alight at ${leg.toName}`,
      instruction: `Get off ${leg.routeCode ?? modeLabel} at ${leg.toName}. Look for: ${toStop?.landmark ?? leg.landmarkCue ?? leg.toName}.`,
      landmark: toStop?.landmark ?? leg.landmarkCue,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    const nextLeg = option.legs[legIndex + 1];
    if (nextLeg && (nextLeg.mode === 'bus' || nextLeg.mode === 'metro')) {
      steps.push({
        id: `${option.id}-leg-${legIndex}-transfer-samehub`,
        legIndex,
        stopId: leg.toStopId,
        mode: leg.mode,
        kind: 'transfer',
        title: `Transfer at ${leg.toName} to ${nextLeg.routeCode ?? nextLeg.mode}`,
        instruction: `Same-hub transfer at ${leg.toName}: walk ~${SAME_HUB_TRANSFER_WALK_MINS} mins to the ${nextLeg.mode === 'metro' ? 'Metro platform' : 'adjacent bus bay'} for ${nextLeg.routeCode ?? nextLeg.mode}.`,
        landmark: toStop?.landmark,
        durationMins: SAME_HUB_TRANSFER_WALK_MINS,
        routeCode: nextLeg.routeCode,
        colorHex: leg.colorHex,
      });
    }
  });

  return steps;
}

/**
 * Re-plans alternatives from the commuter's current stop excluding a missed route.
 */
export function rerouteFromStop(
  params: RerouteFromStopParams,
): JourneySearchResult {
  return planJourneys({
    originStopId: params.currentStopId,
    destinationStopId: params.destinationStopId,
    filter: params.filter,
    graph: params.graph,
    excludeRouteIds: [params.missedRouteId],
    departureMins: params.departureMins,
  });
}
