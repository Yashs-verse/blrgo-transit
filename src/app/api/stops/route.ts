import { NextResponse } from 'next/server';
import { isOutsideCorridor, isValidLatLng } from '@/lib/geo';
import {
  getTransitGraph,
  getTransitNetworkWithSource,
} from '@/lib/repositories/transitRepository';
import {
  findNearbyStops,
  formatMinutes12h,
  getCurrentBengaluruMinutes,
  getStopsInBounds,
  getUpcomingStopDepartures,
  parseTimeToMinutes,
  searchStops,
} from '@/lib/routingEngine';
import type { Route } from '@/types/transit';

const DEFAULT_NEARBY_LIMIT = 6;
const MAX_NEARBY_LIMIT = 50;
const CORRIDOR_RADIUS_KM = 5.0;

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;

  const stopIdParam = searchParams.get('stopId');
  const queryParam = searchParams.get('q');
  const boundsParam = searchParams.get('bounds');
  const zoomParam = searchParams.get('zoom');
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const limitParam = searchParams.get('limit');
  const departureTimeParam = searchParams.get('departureTime');
  const departureMinsParam = searchParams.get('departureMins');

  const parsedQueryMins =
    departureMinsParam !== null && Number.isFinite(Number(departureMinsParam))
      ? ((Math.round(Number(departureMinsParam)) % 1440) + 1440) % 1440
      : parseTimeToMinutes(departureTimeParam) ?? getCurrentBengaluruMinutes();
  const departureTimeLabel = formatMinutes12h(parsedQueryMins);

  // 1. Single stop detail + passing routes + upcoming scheduled departures
  if (stopIdParam && stopIdParam.trim() !== '') {
    const graph = await getTransitGraph();
    const stop = graph.stopsById.get(stopIdParam.trim());
    if (!stop) {
      return NextResponse.json(
        { error: `Unknown stopId: ${stopIdParam}`, code: 'UNKNOWN_STOP' },
        { status: 404 },
      );
    }

    const rids = graph.stopToRouteIds.get(stop.id) ?? [];
    const routes: Route[] = [];
    const seenCodes = new Set<string>();
    for (const rid of rids) {
      const r = graph.routesById.get(rid);
      if (!r || seenCodes.has(r.code)) continue;
      seenCodes.add(r.code);
      routes.push(r);
      if (routes.length >= 30) break;
    }

    const upcomingDepartures = getUpcomingStopDepartures(
      stop.id,
      parsedQueryMins,
      graph,
      12,
    );

    return NextResponse.json(
      { stop, routes, upcomingDepartures, departureTimeLabel },
      { status: 200 },
    );
  }

  // 2. Text search across all Bengaluru stops
  if (queryParam !== null) {
    const graph = await getTransitGraph();
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(limitParam ?? '16', 10) || 16),
    );
    const results = searchStops(queryParam, graph, limit);
    return NextResponse.json(
      {
        results,
        stops: results.map((r) => r.stop),
        totalCatalogStops: graph.network.stops.length,
      },
      { status: 200 },
    );
  }

  // 3. Viewport bounding-box stops for full-bleed map
  if (boundsParam) {
    const parts = boundsParam.split(',').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      return NextResponse.json(
        {
          error: 'bounds must be south,west,north,east numeric values.',
          code: 'INVALID_BOUNDS',
        },
        { status: 400 },
      );
    }
    const [south, west, north, east] = parts;
    const zoom = Number.isFinite(Number(zoomParam)) ? Number(zoomParam) : 12;
    const limit = Math.min(
      400,
      Math.max(20, Number.parseInt(limitParam ?? '220', 10) || 220),
    );
    const graph = await getTransitGraph();
    const stops = getStopsInBounds({ south, west, north, east }, zoom, graph, limit);
    return NextResponse.json({ stops }, { status: 200 });
  }

  // 4. Coordinates lookup (nearby stops)
  const hasLat = latParam !== null && latParam.trim() !== '';
  const hasLng = lngParam !== null && lngParam.trim() !== '';

  if (hasLat !== hasLng) {
    return NextResponse.json(
      {
        error: 'Both lat and lng query parameters must be provided together.',
        code: 'INVALID_COORDINATES',
      },
      { status: 400 },
    );
  }

  if (!hasLat && !hasLng) {
    const { network, source } = await getTransitNetworkWithSource();
    return NextResponse.json(
      {
        stops: network.stops,
        source,
      },
      { status: 200 },
    );
  }

  const lat = Number(latParam);
  const lng = Number(lngParam);

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json(
      {
        error:
          'Invalid coordinates: lat must be in [-90, 90] and lng must be in [-180, 180].',
        code: 'INVALID_COORDINATES',
        details: { lat: latParam, lng: lngParam },
      },
      { status: 400 },
    );
  }

  let limit = DEFAULT_NEARBY_LIMIT;
  if (limitParam !== null && limitParam.trim() !== '') {
    const parsedLimit = Number(limitParam);
    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > MAX_NEARBY_LIMIT
    ) {
      return NextResponse.json(
        {
          error: `Invalid limit: expected an integer between 1 and ${MAX_NEARBY_LIMIT}.`,
          code: 'INVALID_LIMIT',
        },
        { status: 400 },
      );
    }
    limit = parsedLimit;
  }

  const graph = await getTransitGraph();
  const nearbyStops = findNearbyStops({ lat, lng }, graph, limit).map((item) => ({
    ...item,
    upcomingDepartures: getUpcomingStopDepartures(
      item.stop.id,
      parsedQueryMins,
      graph,
      6,
    ),
  }));
  const corridorCheck = isOutsideCorridor(
    lat,
    lng,
    nearbyStops.length > 0 ? nearbyStops.map((n) => n.stop) : graph.network.stops,
    CORRIDOR_RADIUS_KM,
  );

  return NextResponse.json(
    {
      nearbyStops,
      outsideCorridor: corridorCheck.outside,
      nearestKm: corridorCheck.nearestKm,
      departureTimeLabel,
    },
    { status: 200 },
  );
}
