import { NextResponse } from 'next/server';
import { isValidLatLng } from '@/lib/geo';
import type { LatLngPoint, TransitMode } from '@/types/transit';

interface RoadLegRequest {
  key: string;
  mode: TransitMode;
  points: LatLngPoint[];
}

interface RoadPathResult {
  key: string;
  coordinates: [number, number][];
  snapped: boolean;
}

const MAX_CACHE_ENTRIES = 800;
const roadPathCache = new Map<string, [number, number][]>();

function dedupeAndSampleWaypoints(
  points: LatLngPoint[],
  maxWaypoints = 24,
): LatLngPoint[] {
  const deduped: LatLngPoint[] = [];
  for (const pt of points) {
    if (!isValidLatLng(pt.lat, pt.lng)) continue;
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      Math.abs(prev.lat - pt.lat) < 0.00015 &&
      Math.abs(prev.lng - pt.lng) < 0.00015
    ) {
      continue;
    }
    deduped.push(pt);
  }

  if (deduped.length <= maxWaypoints) {
    return deduped;
  }

  const sampled: LatLngPoint[] = [deduped[0]];
  const innerSlots = maxWaypoints - 2;
  for (let i = 1; i <= innerSlots; i += 1) {
    const idx = Math.round((i * (deduped.length - 1)) / (innerSlots + 1));
    sampled.push(deduped[idx]);
  }
  sampled.push(deduped[deduped.length - 1]);
  return sampled;
}

function buildCacheKey(mode: TransitMode, waypoints: LatLngPoint[]): string {
  const profile = mode === 'walk' ? 'foot' : 'driving';
  const serialized = waypoints
    .map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)
    .join(';');
  return `${profile}:${serialized}`;
}

function setCachedPath(cacheKey: string, coords: [number, number][]): void {
  if (roadPathCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = roadPathCache.keys().next().value;
    if (oldestKey) roadPathCache.delete(oldestKey);
  }
  roadPathCache.set(cacheKey, coords);
}

async function snapWaypointsViaOsrm(
  mode: TransitMode,
  rawPoints: LatLngPoint[],
): Promise<{ coordinates: [number, number][]; snapped: boolean }> {
  const waypoints = dedupeAndSampleWaypoints(rawPoints);
  const fallbackCoords: [number, number][] = rawPoints
    .filter((p) => isValidLatLng(p.lat, p.lng))
    .map((p) => [p.lat, p.lng]);

  if (mode === 'metro' || waypoints.length < 2) {
    return { coordinates: fallbackCoords, snapped: false };
  }

  const cacheKey = buildCacheKey(mode, waypoints);
  const cached = roadPathCache.get(cacheKey);
  if (cached) {
    return { coordinates: cached, snapped: true };
  }

  const profile = mode === 'walk' ? 'foot' : 'driving';
  const coordString = waypoints
    .map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`)
    .join(';');
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coordString}?overview=full&geometries=geojson`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) {
      return { coordinates: fallbackCoords, snapped: false };
    }
    const data = (await response.json()) as {
      code?: string;
      routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
    };
    const geoCoords = data.routes?.[0]?.geometry?.coordinates;
    if (data.code !== 'Ok' || !Array.isArray(geoCoords) || geoCoords.length < 2) {
      return { coordinates: fallbackCoords, snapped: false };
    }

    // OSRM GeoJSON uses [lng, lat]; Leaflet Polyline expects [lat, lng]
    const leafletCoords: [number, number][] = geoCoords.map(([lng, lat]) => [
      lat,
      lng,
    ]);
    setCachedPath(cacheKey, leafletCoords);
    return { coordinates: leafletCoords, snapped: true };
  } catch {
    return { coordinates: fallbackCoords, snapped: false };
  }
}

export async function POST(request: Request) {
  let body: { legs?: RoadLegRequest[] };
  try {
    body = (await request.json()) as { legs?: RoadLegRequest[] };
  } catch {
    return NextResponse.json(
      { error: 'Malformed JSON body.' },
      { status: 400 },
    );
  }

  const legs = Array.isArray(body?.legs) ? body.legs.slice(0, 10) : [];
  if (legs.length === 0) {
    return NextResponse.json({ paths: [] satisfies RoadPathResult[] }, { status: 200 });
  }

  const paths: RoadPathResult[] = await Promise.all(
    legs.map(async (leg) => {
      const points = Array.isArray(leg.points) ? leg.points : [];
      const res = await snapWaypointsViaOsrm(leg.mode, points);
      return {
        key: String(leg.key),
        coordinates: res.coordinates,
        snapped: res.snapped,
      };
    }),
  );

  return NextResponse.json({ paths }, { status: 200 });
}
