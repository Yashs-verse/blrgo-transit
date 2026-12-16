import { NextResponse } from 'next/server';
import { BENGALURU_LANDMARK_PLACES } from '@/data/bengaluruPlaces';
import { getTransitGraph } from '@/lib/repositories/transitRepository';
import { searchStops } from '@/lib/routingEngine';

export interface GeocodeResultItem {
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

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    name?: string;
    osm_key?: string;
    osm_value?: string;
    street?: string;
    district?: string;
    locality?: string;
    city?: string;
  };
}

interface ArcGisCandidate {
  address?: string;
  score?: number;
  location?: { x?: number; y?: number };
  attributes?: {
    PlaceName?: string;
    Type?: string;
    Nbrhd?: string;
    District?: string;
    City?: string;
  };
}

const geocodeCache = new Map<string, { ts: number; items: GeocodeResultItem[] }>();
const CACHE_TTL_MS = 1000 * 60 * 15;

function isWithinBengaluruBounds(lat: number, lng: number): boolean {
  return lat >= 12.68 && lat <= 13.35 && lng >= 77.30 && lng <= 77.90;
}

function searchLocalLandmarks(query: string): GeocodeResultItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: GeocodeResultItem; score: number }> = [];

  for (const place of BENGALURU_LANDMARK_PLACES) {
    const nameLower = place.name.toLowerCase();
    const aliasLower = place.aliases.join(' ').toLowerCase();
    const areaLower = place.area.toLowerCase();
    const haystack = `${nameLower} ${aliasLower} ${areaLower}`;

    let score = -1;
    if (nameLower.startsWith(q) || place.aliases.some((a) => a.startsWith(q))) {
      score = 900;
    } else if (nameLower.includes(q) || place.aliases.some((a) => a.includes(q))) {
      score = 700;
    } else if (tokens.length > 1 && tokens.every((t) => haystack.includes(t))) {
      score = 550;
    }

    if (score > 0) {
      scored.push({
        score,
        item: {
          id: place.id,
          kind: 'place',
          category: place.category,
          label: place.name,
          subtitle: `${place.area} · ${place.category}`,
          lat: place.lat,
          lng: place.lng,
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4).map((s) => s.item);
}

function formatPoiCategory(osmKey?: string, osmValue?: string): string {
  const val = (osmValue ?? '').toLowerCase();
  const key = (osmKey ?? '').toLowerCase();
  if (['school', 'college', 'university', 'kindergarten'].includes(val)) return 'Campus';
  if (['office', 'commercial', 'industrial', 'company', 'coworking'].includes(val) || key === 'office') {
    return 'Office';
  }
  if (['hospital', 'clinic', 'doctors', 'pharmacy'].includes(val)) return 'Hospital';
  if (['mall', 'supermarket', 'department_store', 'marketplace'].includes(val)) return 'Mall';
  if (['hotel', 'restaurant', 'cafe'].includes(val)) return 'Spot';
  if (['park', 'stadium', 'attraction', 'museum', 'temple', 'place_of_worship'].includes(val)) {
    return 'Landmark';
  }
  return 'Place';
}

async function fetchPhotonBengaluruPlaces(query: string): Promise<GeocodeResultItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    q: trimmed,
    bbox: '77.30,12.68,77.90,13.35',
    lat: '12.9716',
    lon: '77.5946',
    limit: '8',
    lang: 'en',
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BLRGo-BengaluruTransit/1.0',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const features = data.features ?? [];

    const items: GeocodeResultItem[] = [];
    const seen = new Set<string>();

    for (const f of features) {
      const coords = f.geometry?.coordinates;
      const props = f.properties;
      if (!coords || coords.length < 2 || !props) continue;

      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinBengaluruBounds(lat, lng)) {
        continue;
      }

      const name = (props.name || props.street || '').trim();
      if (!name) continue;
      if (props.osm_value === 'bus_stop' || props.osm_value === 'bus_station') {
        continue;
      }

      const dedupKey = `${name.toLowerCase()}-${lat.toFixed(3)}-${lng.toFixed(3)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const areaParts = [props.district, props.locality, props.street, props.city]
        .filter((p): p is string => Boolean(p && p.trim() && p.trim().toLowerCase() !== name.toLowerCase()));
      const area = areaParts[0] ?? 'Bengaluru';
      const category = formatPoiCategory(props.osm_key, props.osm_value);

      items.push({
        id: `poi-${props.osm_id ?? dedupKey}`,
        kind: 'place',
        category,
        label: name,
        subtitle: `${area} · ${category}`,
        lat,
        lng,
      });
    }

    return items.slice(0, 5);
  } catch {
    return [];
  }
}

async function fetchArcGisBengaluruPlaces(query: string): Promise<GeocodeResultItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const params = new URLSearchParams({
    SingleLine: `${trimmed}, Bengaluru`,
    f: 'json',
    outFields: 'PlaceName,Type,Nbrhd,District,City',
    searchExtent: '77.30,12.68,77.90,13.35',
    location: '77.5946,12.9716',
    maxLocations: '5',
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      },
    );
    clearTimeout(timer);

    if (!res.ok) return [];
    const data = (await res.json()) as { candidates?: ArcGisCandidate[] };
    const candidates = data.candidates ?? [];

    const items: GeocodeResultItem[] = [];
    for (const c of candidates) {
      const lat = Number(c.location?.y);
      const lng = Number(c.location?.x);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinBengaluruBounds(lat, lng)) {
        continue;
      }
      if ((c.score ?? 0) < 75) continue;
      const rawAddress = (c.address ?? '').trim();
      if (!rawAddress || /^bengaluru|^bangalore/i.test(rawAddress)) continue;

      const label = (c.attributes?.PlaceName || rawAddress.split(',')[0] || trimmed).trim();
      const subtitleParts = [
        c.attributes?.Nbrhd || c.attributes?.District || rawAddress.split(',').slice(1, 3).join(',').trim(),
      ].filter(Boolean);
      const category = formatPoiCategory(undefined, c.attributes?.Type);

      items.push({
        id: `arcgis-${lat.toFixed(4)}-${lng.toFixed(4)}-${label.slice(0, 12)}`,
        kind: 'place',
        category,
        label,
        subtitle: `${subtitleParts[0] || 'Bengaluru'} · ${category}`,
        lat,
        lng,
      });
    }

    return items.slice(0, 4);
  } catch {
    return [];
  }
}

async function searchPlacesCached(query: string): Promise<GeocodeResultItem[]> {
  const cacheKey = query.trim().toLowerCase();
  if (cacheKey.length < 2) return [];

  const cached = geocodeCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.items;
  }

  const [photonItems, arcgisItems] = await Promise.all([
    fetchPhotonBengaluruPlaces(query),
    fetchArcGisBengaluruPlaces(query),
  ]);

  const merged: GeocodeResultItem[] = [];
  const seenLabels = new Set<string>();

  for (const item of [...photonItems, ...arcgisItems]) {
    const key = `${item.label.toLowerCase()}-${item.lat.toFixed(2)}-${item.lng.toFixed(2)}`;
    if (seenLabels.has(key)) continue;
    seenLabels.add(key);
    merged.push(item);
  }

  const limited = merged.slice(0, 6);
  if (geocodeCache.size > 300) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey) geocodeCache.delete(oldestKey);
  }
  geocodeCache.set(cacheKey, { ts: Date.now(), items: limited });
  return limited;
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const query = (searchParams.get('q') ?? '').trim();

  const graph = await getTransitGraph();
  const localLandmarks = searchLocalLandmarks(query);
  const stopMatches = searchStops(query, graph, 6).map(
    (entry): GeocodeResultItem => ({
      id: `stop-${entry.stop.id}`,
      kind: 'stop',
      category: entry.hasMetro ? 'Metro' : 'Bus Stop',
      label: entry.stop.name,
      subtitle: `${entry.stop.area} · ${entry.routeCount} routes`,
      lat: entry.stop.lat,
      lng: entry.stop.lng,
      stopId: entry.stop.id,
      hasBus: entry.hasBus,
      hasMetro: entry.hasMetro,
    }),
  );

  const remotePlaces = query.length >= 2 ? await searchPlacesCached(query) : [];

  const combined: GeocodeResultItem[] = [];
  const seen = new Set<string>();

  for (const item of [...localLandmarks, ...stopMatches, ...remotePlaces]) {
    const key = `${item.label.toLowerCase()}-${item.lat.toFixed(3)}-${item.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(item);
  }

  return NextResponse.json(
    {
      results: combined.slice(0, 10),
    },
    { status: 200 },
  );
}
