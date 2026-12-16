import { NextResponse } from 'next/server';
import { isValidLatLng } from '@/lib/geo';
import { fetchGoogleTransitOptions } from '@/lib/googleTransit';
import { getTransitGraph } from '@/lib/repositories/transitRepository';
import {
  formatMinutes12h,
  getCurrentBengaluruMinutes,
  parseTimeToMinutes,
  planJourneys,
} from '@/lib/routingEngine';
import type { LatLngPoint, RouteFilterMode } from '@/types/transit';

const VALID_FILTER_MODES = new Set<RouteFilterMode>([
  'cheapest',
  'balanced',
  'fewest_transfers',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePoint(
  raw: unknown,
  fieldName: string,
): { point?: LatLngPoint; errorResponse?: NextResponse } {
  if (raw === undefined || raw === null) {
    return {};
  }
  if (!isPlainObject(raw)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `${fieldName} must be an object with numeric lat and lng.`,
          code: 'INVALID_COORDINATES',
        },
        { status: 400 },
      ),
    };
  }
  const { lat, lng } = raw;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !isValidLatLng(lat, lng)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `${fieldName} must contain finite lat in [-90, 90] and lng in [-180, 180].`,
          code: 'INVALID_COORDINATES',
        },
        { status: 400 },
      ),
    };
  }
  return { point: { lat, lng } };
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Malformed JSON request body.', code: 'INVALID_JSON' },
      { status: 400 },
    );
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json(
      { error: 'Request body must be a JSON object.', code: 'INVALID_BODY' },
      { status: 400 },
    );
  }

  const rawPreference = rawBody.preference;
  let preference: RouteFilterMode = 'balanced';
  if (rawPreference !== undefined) {
    if (
      typeof rawPreference !== 'string' ||
      !VALID_FILTER_MODES.has(rawPreference as RouteFilterMode)
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid preference: expected 'cheapest', 'balanced', or 'fewest_transfers'.",
          code: 'INVALID_PREFERENCE',
        },
        { status: 400 },
      );
    }
    preference = rawPreference as RouteFilterMode;
  }

  let originStopId: string | undefined;
  if (rawBody.originStopId !== undefined && rawBody.originStopId !== null) {
    if (
      typeof rawBody.originStopId !== 'string' ||
      rawBody.originStopId.trim() === ''
    ) {
      return NextResponse.json(
        {
          error: 'originStopId must be a non-empty string when provided.',
          code: 'INVALID_ORIGIN',
        },
        { status: 400 },
      );
    }
    originStopId = rawBody.originStopId.trim();
  }

  let destinationStopId: string | undefined;
  if (rawBody.destinationStopId !== undefined && rawBody.destinationStopId !== null) {
    if (
      typeof rawBody.destinationStopId !== 'string' ||
      rawBody.destinationStopId.trim() === ''
    ) {
      return NextResponse.json(
        {
          error: 'destinationStopId must be a non-empty string when provided.',
          code: 'INVALID_DESTINATION',
        },
        { status: 400 },
      );
    }
    destinationStopId = rawBody.destinationStopId.trim();
  }

  const parsedUserLoc = parsePoint(rawBody.userLocation, 'userLocation');
  if (parsedUserLoc.errorResponse) return parsedUserLoc.errorResponse;

  const parsedOriginPt = parsePoint(rawBody.originPoint, 'originPoint');
  if (parsedOriginPt.errorResponse) return parsedOriginPt.errorResponse;

  const parsedDestPt = parsePoint(rawBody.destinationPoint, 'destinationPoint');
  if (parsedDestPt.errorResponse) return parsedDestPt.errorResponse;

  const effectiveOriginPoint = parsedOriginPt.point ?? parsedUserLoc.point;
  const effectiveDestPoint = parsedDestPt.point;

  if (!originStopId && !effectiveOriginPoint) {
    return NextResponse.json(
      {
        error:
          'Either originStopId or a valid originPoint / userLocation { lat, lng } is required.',
        code: 'MISSING_ORIGIN',
      },
      { status: 400 },
    );
  }

  if (!destinationStopId && !effectiveDestPoint) {
    return NextResponse.json(
      {
        error: 'destinationStopId or destinationPoint { lat, lng } is required.',
        code: 'MISSING_DESTINATION',
      },
      { status: 400 },
    );
  }

  let excludeRouteIds: string[] | undefined;
  if (rawBody.excludeRouteIds !== undefined) {
    if (
      !Array.isArray(rawBody.excludeRouteIds) ||
      rawBody.excludeRouteIds.some(
        (id) => typeof id !== 'string' || id.trim() === '',
      )
    ) {
      return NextResponse.json(
        {
          error: 'excludeRouteIds must be an array of non-empty route ID strings.',
          code: 'INVALID_EXCLUDE_ROUTES',
        },
        { status: 400 },
      );
    }
    excludeRouteIds = rawBody.excludeRouteIds.map((id) => id.trim());
  }

  let explicitTimeRequested = false;
  let departureMins = getCurrentBengaluruMinutes();
  if (rawBody.departureMins !== undefined && rawBody.departureMins !== null) {
    if (
      typeof rawBody.departureMins !== 'number' ||
      !Number.isFinite(rawBody.departureMins) ||
      rawBody.departureMins < 0 ||
      rawBody.departureMins >= 1440
    ) {
      return NextResponse.json(
        {
          error: 'departureMins must be a number in [0, 1439].',
          code: 'INVALID_DEPARTURE_TIME',
        },
        { status: 400 },
      );
    }
    departureMins = Math.round(rawBody.departureMins) % 1440;
    explicitTimeRequested = true;
  } else if (
    rawBody.departureTime !== undefined &&
    rawBody.departureTime !== null &&
    rawBody.departureTime !== ''
  ) {
    if (typeof rawBody.departureTime !== 'string') {
      return NextResponse.json(
        {
          error: 'departureTime must be a "HH:MM" 24-hour string.',
          code: 'INVALID_DEPARTURE_TIME',
        },
        { status: 400 },
      );
    }
    const parsedTime = parseTimeToMinutes(rawBody.departureTime);
    if (parsedTime === undefined) {
      return NextResponse.json(
        {
          error: 'Invalid departureTime format. Expected "HH:MM" (e.g. "08:30" or "19:15").',
          code: 'INVALID_DEPARTURE_TIME',
        },
        { status: 400 },
      );
    }
    departureMins = parsedTime;
    explicitTimeRequested = true;
  }

  const graph = await getTransitGraph();

  if (destinationStopId && !graph.stopsById.has(destinationStopId)) {
    return NextResponse.json(
      {
        error: `Unknown destinationStopId: ${destinationStopId}`,
        code: 'UNKNOWN_STOP',
      },
      { status: 404 },
    );
  }

  if (originStopId && !graph.stopsById.has(originStopId)) {
    return NextResponse.json(
      {
        error: `Unknown originStopId: ${originStopId}`,
        code: 'UNKNOWN_STOP',
      },
      { status: 404 },
    );
  }

  const result = planJourneys({
    originStopId,
    destinationStopId,
    originPoint: effectiveOriginPoint,
    destinationPoint: effectiveDestPoint,
    filter: preference,
    graph,
    excludeRouteIds,
    departureMins,
  });

  let dataSource: 'google_live' | 'gtfs_schedule' = 'gtfs_schedule';
  const startCoord =
    effectiveOriginPoint ??
    (result.originStop
      ? { lat: result.originStop.lat, lng: result.originStop.lng }
      : null);
  const endCoord =
    effectiveDestPoint ??
    (result.destinationStop
      ? { lat: result.destinationStop.lat, lng: result.destinationStop.lng }
      : null);

  if (startCoord && endCoord && (result.originStop?.id !== result.destinationStop?.id || effectiveOriginPoint || effectiveDestPoint)) {
    const excludeCodes = (excludeRouteIds ?? [])
      .map((id) => graph.routesById.get(id)?.code ?? id)
      .filter(Boolean);

    const googleRes = await fetchGoogleTransitOptions({
      origin: startCoord,
      destination: endCoord,
      originStop: result.originStop,
      destinationStop: result.destinationStop,
      preference,
      departureMins,
      explicitTimeRequested,
      excludeRouteCodes: excludeCodes,
    });

    if (googleRes.usedGoogle && googleRes.options.length > 0) {
      const smartHybrids = result.primaryOptions.filter(
        (opt) => opt.tier === 'smart_hybrid',
      );
      result.primaryOptions = [...googleRes.options, ...smartHybrids];
      dataSource = 'google_live';
    }
  }

  return NextResponse.json(
    {
      result,
      preference,
      departureMins,
      departureTimeLabel: formatMinutes12h(departureMins),
      dataSource,
    },
    { status: 200 },
  );
}
