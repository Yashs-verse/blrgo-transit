import { NextResponse } from 'next/server';
import { isValidLatLng } from '@/lib/geo';
import { getTransitNetwork } from '@/lib/repositories/transitRepository';
import { buildTransitGraph, planJourneys } from '@/lib/routingEngine';
import type { LatLngPoint, RouteFilterMode } from '@/types/transit';

const VALID_FILTER_MODES = new Set<RouteFilterMode>([
  'cheapest',
  'balanced',
  'fewest_transfers',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

  const rawDestination = rawBody.destinationStopId;
  if (typeof rawDestination !== 'string' || rawDestination.trim() === '') {
    return NextResponse.json(
      {
        error: 'destinationStopId is required and must be a non-empty string.',
        code: 'MISSING_DESTINATION',
      },
      { status: 400 },
    );
  }
  const destinationStopId = rawDestination.trim();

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

  let userLocation: LatLngPoint | undefined;
  if (rawBody.userLocation !== undefined && rawBody.userLocation !== null) {
    if (!isPlainObject(rawBody.userLocation)) {
      return NextResponse.json(
        {
          error: 'userLocation must be an object with numeric lat and lng.',
          code: 'INVALID_COORDINATES',
        },
        { status: 400 },
      );
    }
    const { lat, lng } = rawBody.userLocation;
    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !isValidLatLng(lat, lng)
    ) {
      return NextResponse.json(
        {
          error:
            'userLocation must contain finite lat in [-90, 90] and lng in [-180, 180].',
          code: 'INVALID_COORDINATES',
        },
        { status: 400 },
      );
    }
    userLocation = { lat, lng };
  }

  if (!originStopId && !userLocation) {
    return NextResponse.json(
      {
        error:
          'Either originStopId or a valid userLocation { lat, lng } is required.',
        code: 'MISSING_ORIGIN',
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

  const network = await getTransitNetwork();
  const graph = buildTransitGraph(network);

  if (!graph.stopsById.has(destinationStopId)) {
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
    originPoint: userLocation,
    filter: preference,
    graph,
    excludeRouteIds,
  });

  return NextResponse.json({ result, preference }, { status: 200 });
}
