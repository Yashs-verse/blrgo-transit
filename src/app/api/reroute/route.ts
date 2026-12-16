import { NextResponse } from 'next/server';
import { getTransitGraph } from '@/lib/repositories/transitRepository';
import {
  formatMinutes12h,
  getCurrentBengaluruMinutes,
  parseTimeToMinutes,
  planJourneys,
  rerouteFromStop,
} from '@/lib/routingEngine';
import type { RouteFilterMode } from '@/types/transit';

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

  const rawCurrentStop = rawBody.currentStopId;
  if (typeof rawCurrentStop !== 'string' || rawCurrentStop.trim() === '') {
    return NextResponse.json(
      {
        error: 'currentStopId is required and must be a non-empty string.',
        code: 'MISSING_CURRENT_STOP',
      },
      { status: 400 },
    );
  }
  const currentStopId = rawCurrentStop.trim();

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

  let missedRouteId: string | undefined;
  if (rawBody.missedRouteId !== undefined && rawBody.missedRouteId !== null) {
    if (typeof rawBody.missedRouteId !== 'string') {
      return NextResponse.json(
        {
          error: 'missedRouteId must be a string when provided.',
          code: 'INVALID_MISSED_ROUTE',
        },
        { status: 400 },
      );
    }
    const trimmed = rawBody.missedRouteId.trim();
    if (trimmed.length > 0) {
      missedRouteId = trimmed;
    }
  }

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
          error: 'Invalid departureTime format. Expected "HH:MM".',
          code: 'INVALID_DEPARTURE_TIME',
        },
        { status: 400 },
      );
    }
    departureMins = parsedTime;
  }

  const graph = await getTransitGraph();

  if (!graph.stopsById.has(currentStopId)) {
    return NextResponse.json(
      {
        error: `Unknown currentStopId: ${currentStopId}`,
        code: 'UNKNOWN_STOP',
      },
      { status: 404 },
    );
  }

  if (!graph.stopsById.has(destinationStopId)) {
    return NextResponse.json(
      {
        error: `Unknown destinationStopId: ${destinationStopId}`,
        code: 'UNKNOWN_STOP',
      },
      { status: 404 },
    );
  }

  const result = missedRouteId
    ? rerouteFromStop({
        currentStopId,
        destinationStopId,
        missedRouteId,
        filter: preference,
        graph,
        departureMins,
      })
    : planJourneys({
        originStopId: currentStopId,
        destinationStopId,
        filter: preference,
        graph,
        departureMins,
      });

  return NextResponse.json(
    {
      result,
      preference,
      departureMins,
      departureTimeLabel: formatMinutes12h(departureMins),
    },
    { status: 200 },
  );
}
