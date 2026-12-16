import type {
  CorridorPreset,
  HubWalkEdge,
  JourneySearchResult,
  LatLngPoint,
  NearbyStopResult,
  Route,
  RouteFilterMode,
  RouteStop,
  Stop,
  StopDepartureSchedule,
  TransitNetwork,
} from '@/types/transit';

export interface HydratedRouteStop {
  stop_sequence: number;
  mins_from_start: number;
  distance_from_start_km: number;
  stop: Stop;
}

export interface HydratedRoute extends Route {
  stops: HydratedRouteStop[];
}

export interface FetchStopsResponse {
  stops: Stop[];
  source: 'supabase' | 'local';
}

export interface FetchNearbyStopsResponse {
  nearbyStops: NearbyStopResult[];
  outsideCorridor: boolean;
  nearestKm: number;
  departureTimeLabel?: string;
}

export interface FetchStopDetailResponse {
  stop: Stop;
  routes: Route[];
  upcomingDepartures?: StopDepartureSchedule[];
  departureTimeLabel?: string;
}

export interface GeocodePlaceResult {
  id: string;
  kind: 'stop' | 'place';
  category?: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  stopId?: string;
  hasBus?: boolean;
  hasMetro?: boolean;
}

export interface GeocodeSearchResponse {
  results: GeocodePlaceResult[];
}

export interface FetchRoutesResponse {
  routes: HydratedRoute[];
  totalRoutes?: number;
  hubWalkEdges: HubWalkEdge[];
  presets: CorridorPreset[];
}

export interface PlanJourneyRequest {
  originStopId?: string;
  destinationStopId?: string;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  userLocation?: LatLngPoint;
  preference?: RouteFilterMode;
  excludeRouteIds?: string[];
  departureTime?: string;
  departureMins?: number;
}

export interface RerouteJourneyRequest {
  currentStopId: string;
  destinationStopId: string;
  missedRouteId?: string;
  preference?: RouteFilterMode;
  departureTime?: string;
  departureMins?: number;
}

export interface JourneyPlanResponse {
  result: JourneySearchResult;
  preference: RouteFilterMode;
  departureMins?: number;
  departureTimeLabel?: string;
  dataSource?: 'google_live' | 'gtfs_schedule';
}

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  details?: unknown;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildApiUrl(path: string, baseUrl?: string): string {
  if (!baseUrl) {
    return path;
  }
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  return `${normalizedBase}${path}`;
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const rawText = await response.text();
  let parsed: unknown = null;

  if (rawText.length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        throw new ApiClientError(
          response.statusText || `Request failed with status ${response.status}`,
          response.status,
        );
      }
      throw new ApiClientError(
        'Received invalid JSON response from transit API.',
        response.status,
      );
    }
  }

  if (!response.ok) {
    const errorBody = (
      typeof parsed === 'object' && parsed !== null ? parsed : {}
    ) as ApiErrorPayload;
    const message =
      typeof errorBody.error === 'string' && errorBody.error.trim().length > 0
        ? errorBody.error
        : response.statusText || `Request failed with status ${response.status}`;

    throw new ApiClientError(
      message,
      response.status,
      errorBody.code,
      errorBody.details,
    );
  }

  return parsed as T;
}

export async function fetchStops(baseUrl?: string): Promise<Stop[]> {
  const response = await fetch(buildApiUrl('/api/stops', baseUrl), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonResponse<FetchStopsResponse>(response);
  return data.stops;
}

export async function fetchStopsInBounds(
  bounds: { south: number; west: number; north: number; east: number },
  zoom: number,
  limit = 220,
  baseUrl?: string,
): Promise<Stop[]> {
  const params = new URLSearchParams({
    bounds: `${bounds.south.toFixed(5)},${bounds.west.toFixed(5)},${bounds.north.toFixed(5)},${bounds.east.toFixed(5)}`,
    zoom: zoom.toFixed(1),
    limit: String(limit),
  });
  const response = await fetch(
    buildApiUrl(`/api/stops?${params.toString()}`, baseUrl),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
  );
  const data = await parseJsonResponse<{ stops: Stop[] }>(response);
  return data.stops;
}

export async function fetchStopDetail(
  stopId: string,
  baseUrl?: string,
  departureTime?: string,
): Promise<FetchStopDetailResponse> {
  const params = new URLSearchParams({ stopId });
  if (departureTime) {
    params.set('departureTime', departureTime);
  }
  const response = await fetch(
    buildApiUrl(`/api/stops?${params.toString()}`, baseUrl),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
  );
  return parseJsonResponse<FetchStopDetailResponse>(response);
}

export async function searchStopsAndPlaces(
  query: string,
  baseUrl?: string,
): Promise<GeocodePlaceResult[]> {
  const params = new URLSearchParams({ q: query });
  const response = await fetch(
    buildApiUrl(`/api/geocode?${params.toString()}`, baseUrl),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
  );
  const data = await parseJsonResponse<GeocodeSearchResponse>(response);
  return data.results;
}

export async function fetchNearbyStops(
  lat: number,
  lng: number,
  limit?: number,
  baseUrl?: string,
  departureTime?: string,
): Promise<FetchNearbyStopsResponse> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  });
  if (limit !== undefined) {
    params.set('limit', String(limit));
  }
  if (departureTime) {
    params.set('departureTime', departureTime);
  }

  const response = await fetch(
    buildApiUrl(`/api/stops?${params.toString()}`, baseUrl),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
  );
  return parseJsonResponse<FetchNearbyStopsResponse>(response);
}

export async function fetchRoutes(
  baseUrl?: string,
): Promise<FetchRoutesResponse> {
  const response = await fetch(buildApiUrl('/api/routes', baseUrl), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJsonResponse<FetchRoutesResponse>(response);
}

export async function planJourney(
  payload: PlanJourneyRequest,
  baseUrl?: string,
): Promise<JourneyPlanResponse> {
  const response = await fetch(buildApiUrl('/api/plan', baseUrl), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<JourneyPlanResponse>(response);
}

export async function rerouteJourney(
  payload: RerouteJourneyRequest,
  baseUrl?: string,
): Promise<JourneyPlanResponse> {
  const response = await fetch(buildApiUrl('/api/reroute', baseUrl), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<JourneyPlanResponse>(response);
}

/**
 * Fetches `/api/stops` and `/api/routes` in parallel and reconstructs a
 * normalized `TransitNetwork` snapshot for client-side hydration.
 */
export async function buildTransitNetworkFromApi(
  baseUrl?: string,
): Promise<TransitNetwork> {
  const [stops, routesPayload] = await Promise.all([
    fetchStops(baseUrl),
    fetchRoutes(baseUrl),
  ]);

  if (stops.length === 0 || routesPayload.routes.length === 0) {
    throw new ApiClientError(
      'Transit API returned an empty stops or routes catalog.',
      502,
      'EMPTY_NETWORK',
    );
  }

  const routes: Route[] = [];
  const routeStops: RouteStop[] = [];

  for (const hydratedRoute of routesPayload.routes) {
    const { stops: orderedStops, ...route } = hydratedRoute;
    routes.push(route);

    for (const rs of orderedStops) {
      routeStops.push({
        route_id: route.id,
        stop_id: rs.stop.id,
        stop_sequence: rs.stop_sequence,
        mins_from_start: rs.mins_from_start,
        distance_from_start_km: rs.distance_from_start_km,
      });
    }
  }

  routeStops.sort((a, b) => {
    if (a.route_id !== b.route_id) {
      return a.route_id.localeCompare(b.route_id);
    }
    return a.stop_sequence - b.stop_sequence;
  });

  return {
    stops,
    routes,
    routeStops,
    hubWalkEdges: routesPayload.hubWalkEdges,
    presets: routesPayload.presets,
  };
}
