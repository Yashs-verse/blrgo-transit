export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type RouteMode = 'bus' | 'metro';

export type RouteServiceTier =
  | 'ordinary'
  | 'vajra_ac'
  | 'vayu_vajra'
  | 'metro_green'
  | 'metro_purple'
  | 'metro_yellow'
  | 'metro_pink';

/**
 * Relational `stops` table mirror (Phase 1 local seed -> Phase 2 PostgreSQL).
 */
export interface Stop {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  landmark: string;
  aliases: string[];
  is_interchange: boolean;
  has_shelter: boolean;
  has_seating: boolean;
  has_lighting: boolean;
  is_metro_interchange: boolean;
  is_wheelchair_accessible: boolean;
}

/**
 * Relational `routes` table mirror (Phase 1 local seed -> Phase 2 PostgreSQL).
 */
export interface Route {
  id: string;
  code: string;
  name: string;
  mode: RouteMode;
  service_tier: RouteServiceTier;
  headway_mins: number;
  is_bidirectional: boolean;
  color_hex: string;
  departure_mins?: number[];
}

/**
 * Relational `route_stops` table mirror (Phase 1 local seed -> Phase 2 PostgreSQL).
 */
export interface RouteStop {
  route_id: string;
  stop_id: string;
  stop_sequence: number;
  mins_from_start: number;
  distance_from_start_km: number;
}

/**
 * Explicit pedestrian connection between physically separate bus and metro hubs.
 */
export interface HubWalkEdge {
  from_stop_id: string;
  to_stop_id: string;
  distance_meters: number;
  walk_mins: number;
  guidance: string;
}

/**
 * Quick-pick commuter corridor preset for newcomer discovery.
 */
export interface CorridorPreset {
  id: string;
  label: string;
  origin_stop_id: string;
  destination_stop_id: string;
  description: string;
  tag?: string;
}

/**
 * Normalized network snapshot returned by `TransitRepository`.
 */
export interface TransitNetwork {
  stops: Stop[];
  routes: Route[];
  routeStops: RouteStop[];
  hubWalkEdges: HubWalkEdge[];
  presets: CorridorPreset[];
}

export type JourneyTier =
  | 'direct'
  | 'transfer_1'
  | 'transfer_2'
  | 'smart_hybrid'
  | 'fallback';

export type RouteFilterMode = 'cheapest' | 'balanced' | 'fewest_transfers';

export type TransitMode = 'walk' | 'bus' | 'metro' | 'connector';

export interface JourneyLeg {
  mode: TransitMode;
  routeId?: string;
  routeCode?: string;
  routeName?: string;
  serviceTier?: RouteServiceTier;
  colorHex: string;
  fromStopId?: string;
  fromName: string;
  toStopId?: string;
  toName: string;
  fromLatLng: LatLngPoint;
  toLatLng: LatLngPoint;
  intermediateStops: Stop[];
  durationMins: number;
  distanceKm: number;
  fareInr: number;
  instruction: string;
  landmarkCue?: string;
  headwayMins?: number;
  providerName?: string;
  departAtLabel?: string;
  arriveAtLabel?: string;
  waitMins?: number;
  nextDepartures?: string[];
  serviceStatus?: 'operating' | 'last_bus' | 'after_hours';
  pathCoords?: [number, number][];
  stopCount?: number;
}

export interface JourneyOption {
  id: string;
  tier: JourneyTier;
  title: string;
  legs: JourneyLeg[];
  totalFareInr: number;
  totalDurationMins: number;
  transferCount: number;
  modeChain: string[];
  savingsVsCabInr: number;
  directCabFareInr: number;
  connectorReason?: string;
  departAtLabel?: string;
  arriveAtLabel?: string;
  nextDepartureInMins?: number;
  serviceStatus?: 'operating' | 'last_bus' | 'after_hours';
}

export interface JourneySearchResult {
  originStop: Stop | null;
  destinationStop: Stop | null;
  primaryOptions: JourneyOption[];
  fallbackOptions: JourneyOption[];
}

export interface StopDepartureSchedule {
  routeId: string;
  routeCode: string;
  routeName: string;
  mode: 'bus' | 'metro';
  serviceTier?: RouteServiceTier;
  colorHex: string;
  destinationName: string;
  nextDepartures: string[];
  waitMins: number;
  serviceStatus: 'operating' | 'last_bus' | 'after_hours';
}

export interface NearbyStopResult {
  stop: Stop;
  rawKm: number;
  walkKm: number;
  walkMins: number;
  routes: Route[];
  requiresConnector: boolean;
  upcomingDepartures?: StopDepartureSchedule[];
}

export type CoPilotStepKind =
  | 'walk'
  | 'board'
  | 'ride'
  | 'countdown'
  | 'transfer'
  | 'alight'
  | 'connector';

export interface CoPilotStep {
  id: string;
  legIndex: number;
  stopId?: string;
  mode: TransitMode;
  kind: CoPilotStepKind;
  title: string;
  instruction: string;
  landmark?: string;
  durationMins?: number;
  routeCode?: string;
  colorHex: string;
}
