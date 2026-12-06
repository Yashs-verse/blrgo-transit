import { NextResponse } from 'next/server';
import { isOutsideCorridor, isValidLatLng } from '@/lib/geo';
import { getTransitNetworkWithSource } from '@/lib/repositories/transitRepository';
import { findNearbyStops } from '@/lib/routingEngine';

const DEFAULT_NEARBY_LIMIT = 5;
const MAX_NEARBY_LIMIT = 50;
const CORRIDOR_RADIUS_KM = 5.0;

export async function GET(request?: Request) {
  const searchParams = request
    ? new URL(request.url).searchParams
    : new URLSearchParams();

  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const limitParam = searchParams.get('limit');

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

  const { network } = await getTransitNetworkWithSource();
  const nearbyStops = findNearbyStops({ lat, lng }, network, limit);
  const corridorCheck = isOutsideCorridor(
    lat,
    lng,
    network.stops,
    CORRIDOR_RADIUS_KM,
  );

  return NextResponse.json(
    {
      nearbyStops,
      outsideCorridor: corridorCheck.outside,
      nearestKm: corridorCheck.nearestKm,
    },
    { status: 200 },
  );
}
