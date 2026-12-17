import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as getGeocode } from '@/app/api/geocode/route';
import { GET as getMonetize, POST as postMonetize } from '@/app/api/monetize/route';
import {
  DELETE as deleteMonetizeAuth,
  POST as postMonetizeAuth,
} from '@/app/api/monetize/auth/route';
import { POST as postPlan } from '@/app/api/plan/route';
import { POST as postReroute } from '@/app/api/reroute/route';
import { POST as postRoadPath } from '@/app/api/road-path/route';
import { GET as getRoutes } from '@/app/api/routes/route';
import { GET as getStops } from '@/app/api/stops/route';
import {
  CORRIDOR_PRESETS,
  CORRIDOR_ROUTE_STOPS,
  CORRIDOR_ROUTES,
  CORRIDOR_STOPS,
  HUB_WALK_EDGES,
} from '@/data/transitData';
import {
  ApiClientError,
  buildTransitNetworkFromApi,
  fetchNearbyStops,
  fetchRoutes,
  fetchStops,
  planJourney,
  rerouteJourney,
} from '@/lib/apiClient';
import {
  decodeGooglePolyline,
  fetchGoogleTransitOptions,
} from '@/lib/googleTransit';
import { cleanBmtcRouteCode } from '@/lib/repositories/localTransitRepo';
import { pickContextualSponsor } from '@/lib/monetize';
import { buildUberDeepLink } from '@/lib/rideLinks';
import { getTransitNetworkWithSource } from '@/lib/repositories/transitRepository';
import {
  createSupabaseTransitRepo,
  mapSupabaseRowsToTransitNetwork,
  supabaseTransitRepo,
} from '@/lib/supabaseTransitRepo';

function createMockSupabaseClient(
  tableResponses: Record<string, { data: unknown[] | null; error: { message: string } | null }>,
): SupabaseClient {
  return {
    from: vi.fn((table: string) => ({
      select: vi.fn().mockResolvedValue(
        tableResponses[table] ?? { data: [], error: null },
      ),
    })),
  } as unknown as SupabaseClient;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('supabaseTransitRepo.ts', () => {
  it('maps raw Supabase rows, coerces numeric strings, sorts routeStops, and filters dangling FKs', () => {
    const network = mapSupabaseRowsToTransitNetwork({
      stops: [
        {
          id: 'svit-gate',
          name: 'SVIT Gate',
          area: 'Rajanukunte',
          lat: '13.1682',
          lng: '77.5608',
          landmark: 'Outside SVIT Main Gate',
          aliases: ['SVIT', 'Rajanukunte'],
          is_interchange: false,
          has_shelter: true,
          has_seating: false,
          has_lighting: true,
          is_metro_interchange: false,
          is_wheelchair_accessible: false,
        },
        {
          id: 'majestic-bus',
          name: 'Majestic Bus Station',
          area: 'Majestic',
          lat: 12.9767,
          lng: 77.5713,
          landmark: 'Kempegowda Bus Station',
          aliases: null,
          is_interchange: true,
          has_shelter: true,
          has_seating: true,
          has_lighting: true,
          is_metro_interchange: true,
          is_wheelchair_accessible: true,
        },
      ],
      routes: [
        {
          id: 'bmtc-285m',
          code: '285-M',
          name: 'Rajanukunte - Majestic',
          mode: 'bus',
          service_tier: 'ordinary',
          headway_mins: '20',
          is_bidirectional: true,
          color_hex: '#0F766E',
        },
        {
          id: 'bmtc-284',
          code: '284',
          name: 'Yelahanka - Majestic',
          mode: 'bus',
          service_tier: 'ordinary',
          headway_mins: '15',
          is_bidirectional: true,
          color_hex: '#0F766E',
        },
      ],
      // Deliberately out of order + includes a dangling stop_id
      routeStops: [
        {
          route_id: 'bmtc-285m',
          stop_id: 'majestic-bus',
          stop_sequence: '2',
          mins_from_start: '64',
          distance_from_start_km: '28.1',
        },
        {
          route_id: 'bmtc-285m',
          stop_id: 'svit-gate',
          stop_sequence: '1',
          mins_from_start: '0',
          distance_from_start_km: '0',
        },
        {
          route_id: 'bmtc-284',
          stop_id: 'majestic-bus',
          stop_sequence: '1',
          mins_from_start: '0',
          distance_from_start_km: '0.0',
        },
        {
          route_id: 'bmtc-285m',
          stop_id: 'non-existent-stop',
          stop_sequence: '3',
          mins_from_start: '70',
          distance_from_start_km: '30.5',
        },
      ],
      hubWalks: [
        {
          from_stop_id: 'svit-gate',
          to_stop_id: 'majestic-bus',
          distance_meters: '250',
          walk_mins: '4',
          guidance: 'Walk via footbridge',
        },
        {
          from_stop_id: 'svit-gate',
          to_stop_id: 'missing-stop',
          distance_meters: '100',
          walk_mins: '2',
          guidance: 'Should be filtered out',
        },
      ],
    });

    expect(network.stops[0].lat).toBe(13.1682);
    expect(typeof network.stops[0].lat).toBe('number');
    expect(network.stops[1].aliases).toEqual([]);
    expect(network.routes[0].headway_mins).toBe(20);

    // Sorted by (route_id, stop_sequence) and dangling FK removed
    expect(network.routeStops).toHaveLength(3);
    expect(network.routeStops[0]).toEqual({
      route_id: 'bmtc-284',
      stop_id: 'majestic-bus',
      stop_sequence: 1,
      mins_from_start: 0,
      distance_from_start_km: 0,
    });
    expect(network.routeStops[1]).toEqual({
      route_id: 'bmtc-285m',
      stop_id: 'svit-gate',
      stop_sequence: 1,
      mins_from_start: 0,
      distance_from_start_km: 0,
    });
    expect(network.routeStops[2]).toEqual({
      route_id: 'bmtc-285m',
      stop_id: 'majestic-bus',
      stop_sequence: 2,
      mins_from_start: 64,
      distance_from_start_km: 28.1,
    });
    expect(typeof network.routeStops[2].distance_from_start_km).toBe('number');

    expect(network.hubWalkEdges).toHaveLength(1);
    expect(network.hubWalkEdges[0].distance_meters).toBe(250);
    expect(network.hubWalkEdges[0].walk_mins).toBe(4);

    // Presets filtered to stops present in network
    expect(
      network.presets.every(
        (p) =>
          (p.origin_stop_id === 'svit-gate' || p.origin_stop_id === 'majestic-bus') &&
          (p.destination_stop_id === 'svit-gate' ||
            p.destination_stop_id === 'majestic-bus'),
      ),
    ).toBe(true);
  });

  it('queries all 4 tables in createSupabaseTransitRepo and throws on DB errors or empty tables', async () => {
    const validClient = createMockSupabaseClient({
      stops: { data: CORRIDOR_STOPS, error: null },
      routes: { data: CORRIDOR_ROUTES, error: null },
      route_stops: { data: CORRIDOR_ROUTE_STOPS, error: null },
      hub_walks: { data: HUB_WALK_EDGES, error: null },
    });

    const repo = createSupabaseTransitRepo(validClient);
    const network = await repo.getNetwork();
    expect(network.stops).toHaveLength(25);
    expect(network.routes).toHaveLength(12);
    expect(network.routeStops).toHaveLength(CORRIDOR_ROUTE_STOPS.length);
    expect(network.hubWalkEdges).toHaveLength(2);
    expect(network.presets).toHaveLength(CORRIDOR_PRESETS.length);

    const errorClient = createMockSupabaseClient({
      stops: { data: null, error: { message: 'connection refused' } },
      routes: { data: CORRIDOR_ROUTES, error: null },
      route_stops: { data: [], error: null },
      hub_walks: { data: [], error: null },
    });
    await expect(createSupabaseTransitRepo(errorClient).getNetwork()).rejects.toThrow(
      /Failed to load stops from Supabase: connection refused/,
    );

    const emptyClient = createMockSupabaseClient({
      stops: { data: [], error: null },
      routes: { data: [], error: null },
      route_stops: { data: [], error: null },
      hub_walks: { data: [], error: null },
    });
    await expect(createSupabaseTransitRepo(emptyClient).getNetwork()).rejects.toThrow(
      /empty or incomplete/,
    );
  });

  it('falls back gracefully to localTransitRepo when Supabase runtime query fails', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(supabaseTransitRepo, 'getNetwork').mockRejectedValueOnce(
      new Error('Simulated Supabase outage'),
    );

    const { network, source } = await getTransitNetworkWithSource();
    expect(source).toBe('local');
    expect(network.stops.length).toBeGreaterThan(4000);
    expect(network.routes.length).toBeGreaterThan(8000);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Simulated Supabase outage'),
    );
  });
});

describe('Next.js App Router /api/* endpoints', () => {
  it('GET /api/stops returns city-wide stops, supports search/bounds/detail, and validates coords', async () => {
    const allRes = await getStops(new Request('http://localhost/api/stops'));
    expect(allRes.status).toBe(200);
    const allJson = await allRes.json();
    expect(allJson.stops.length).toBeGreaterThan(4000);
    expect(allJson.source).toBe('local');

    // Text search across city-wide stops
    const searchRes = await getStops(
      new Request('http://localhost/api/stops?q=electronic+city&limit=5'),
    );
    expect(searchRes.status).toBe(200);
    const searchJson = await searchRes.json();
    expect(searchJson.stops.length).toBeGreaterThan(0);

    // Viewport bounds lookup
    const boundsRes = await getStops(
      new Request('http://localhost/api/stops?bounds=12.90,77.55,13.05,77.65&zoom=13&limit=50'),
    );
    expect(boundsRes.status).toBe(200);
    const boundsJson = await boundsRes.json();
    expect(boundsJson.stops.length).toBeGreaterThan(0);
    expect(boundsJson.stops.length).toBeLessThanOrEqual(50);

    // Single stop detail + passing routes
    const detailRes = await getStops(
      new Request('http://localhost/api/stops?stopId=hebbal'),
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.stop.id).toBe('hebbal');
    expect(detailJson.routes.length).toBeGreaterThan(5);

    // Near Hebbal (13.0420, 77.5914)
    const nearbyRes = await getStops(
      new Request('http://localhost/api/stops?lat=13.0420&lng=77.5914&limit=3'),
    );
    expect(nearbyRes.status).toBe(200);
    const nearbyJson = await nearbyRes.json();
    expect(nearbyJson.nearbyStops).toHaveLength(3);
    expect(nearbyJson.nearbyStops[0].rawKm).toBeLessThanOrEqual(
      nearbyJson.nearbyStops[1].rawKm,
    );
    expect(nearbyJson.outsideCorridor).toBe(false);
    expect(nearbyJson.nearestKm).toBeLessThan(0.5);

    // Far outside Bengaluru
    const farRes = await getStops(
      new Request('http://localhost/api/stops?lat=12.2000&lng=77.5000'),
    );
    expect(farRes.status).toBe(200);
    const farJson = await farRes.json();
    expect(farJson.outsideCorridor).toBe(true);
    expect(farJson.nearestKm).toBeGreaterThan(5.0);

    // Validation errors -> 400
    const missingLngRes = await getStops(
      new Request('http://localhost/api/stops?lat=13.0358'),
    );
    expect(missingLngRes.status).toBe(400);

    const outOfRangeRes = await getStops(
      new Request('http://localhost/api/stops?lat=95&lng=77.5970'),
    );
    expect(outOfRangeRes.status).toBe(400);

    const nonNumericRes = await getStops(
      new Request('http://localhost/api/stops?lat=abc&lng=77.5970'),
    );
    expect(nonNumericRes.status).toBe(400);

    const invalidLimitRes = await getStops(
      new Request('http://localhost/api/stops?lat=13.0358&lng=77.5970&limit=0'),
    );
    expect(invalidLimitRes.status).toBe(400);
  });

  it('GET /api/routes returns hydrated city routes with ordered stops, hubWalkEdges, and presets', async () => {
    const res = await getRoutes(new Request('http://localhost/api/routes?limit=12'));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.routes).toHaveLength(12);
    expect(json.totalRoutes).toBeGreaterThan(8000);
    expect(json.hubWalkEdges).toHaveLength(2);
    expect(json.presets).toHaveLength(CORRIDOR_PRESETS.length);

    for (const route of json.routes) {
      expect(Array.isArray(route.stops)).toBe(true);
      expect(route.stops.length).toBeGreaterThan(1);
      for (let i = 1; i < route.stops.length; i++) {
        expect(route.stops[i].stop_sequence).toBeGreaterThan(
          route.stops[i - 1].stop_sequence,
        );
      }
      expect(route.stops[0].stop).toHaveProperty('id');
      expect(route.stops[0].stop).toHaveProperty('name');
    }
  });

  it('GET /api/geocode returns matching Bengaluru stops and campuses/landmarks cleanly', async () => {
    const res = await getGeocode(
      new Request('http://localhost/api/geocode?q=koramangala'),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.results.length).toBeGreaterThan(0);
    expect(json.results[0]).toHaveProperty('lat');
    expect(json.results[0]).toHaveProperty('lng');

    const campusRes = await getGeocode(
      new Request('http://localhost/api/geocode?q=Polaris+school+of+technology'),
    );
    expect(campusRes.status).toBe(200);
    const campusJson = await campusRes.json();
    expect(campusJson.results.length).toBeGreaterThan(0);
    expect(campusJson.results[0].label).toContain('Polaris');
  });

  it('POST /api/plan plans cross-city Bengaluru journeys across stops and coordinates', async () => {
    // Malformed JSON -> 400
    const badJsonRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: '{bad json',
      }),
    );
    expect(badJsonRes.status).toBe(400);

    // Missing destinationStopId -> 400
    const missingDestRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({ originStopId: 'hebbal' }),
      }),
    );
    expect(missingDestRes.status).toBe(400);

    // Missing both originStopId and userLocation -> 400
    const missingOriginRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({ destinationStopId: 'majestic-bus' }),
      }),
    );
    expect(missingOriginRes.status).toBe(400);

    // Invalid preference -> 400
    const badPrefRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({
          originStopId: 'hebbal',
          destinationStopId: 'majestic-bus',
          preference: 'fastest_cab',
        }),
      }),
    );
    expect(badPrefRes.status).toBe(400);

    // Unknown stop -> 404
    const unknownStopRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({
          originStopId: 'unknown-stop',
          destinationStopId: 'majestic-bus',
        }),
      }),
    );
    expect(unknownStopRes.status).toBe(404);

    // Valid journey plan (svit-gate -> mg-road-metro)
    const validRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({
          originStopId: 'svit-gate',
          destinationStopId: 'mg-road-metro',
          preference: 'cheapest',
        }),
      }),
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.preference).toBe('cheapest');
    expect(validJson.result.originStop.id).toBe('svit-gate');
    expect(validJson.result.destinationStop.id).toBe('mg-road-metro');
    expect(validJson.result.primaryOptions.length).toBeGreaterThan(0);
    expect(
      validJson.result.primaryOptions.some(
        (opt: { tier: string }) => opt.tier === 'fallback',
      ),
    ).toBe(false);
    expect(validJson.result.fallbackOptions).toHaveLength(3);
    expect(
      validJson.result.fallbackOptions.every(
        (opt: { tier: string }) => opt.tier === 'fallback',
      ),
    ).toBe(true);

    // Cross-city Bengaluru trip: Electronic City -> Whitefield (Kadugodi) Metro
    const crossCityRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({
          originStopId: 'bmtc-electronic-city',
          destinationStopId: 'metro-whitefield-kadugodi',
          preference: 'balanced',
        }),
      }),
    );
    expect(crossCityRes.status).toBe(200);
    const crossCityJson = await crossCityRes.json();
    expect(crossCityJson.result.primaryOptions.length).toBeGreaterThan(0);

    // Door-to-door coordinate trip: Koramangala -> Yelahanka
    const pointToPointRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        body: JSON.stringify({
          originPoint: { lat: 12.9352, lng: 77.6245 },
          destinationPoint: { lat: 13.1005, lng: 77.588 },
          preference: 'balanced',
        }),
      }),
    );
    expect(pointToPointRes.status).toBe(200);
    const pointToPointJson = await pointToPointRes.json();
    expect(pointToPointJson.result.primaryOptions.length).toBeGreaterThan(0);
  });

  it('POST /api/reroute validates payloads and excludes missedRouteId from primary options', async () => {
    const missingStopRes = await postReroute(
      new Request('http://localhost/api/reroute', {
        method: 'POST',
        body: JSON.stringify({ destinationStopId: 'majestic-bus' }),
      }),
    );
    expect(missingStopRes.status).toBe(400);

    const unknownStopRes = await postReroute(
      new Request('http://localhost/api/reroute', {
        method: 'POST',
        body: JSON.stringify({
          currentStopId: 'does-not-exist',
          destinationStopId: 'majestic-bus',
          missedRouteId: 'bmtc-285m',
        }),
      }),
    );
    expect(unknownStopRes.status).toBe(404);

    const rerouteRes = await postReroute(
      new Request('http://localhost/api/reroute', {
        method: 'POST',
        body: JSON.stringify({
          currentStopId: 'hebbal',
          destinationStopId: 'majestic-bus',
          missedRouteId: 'bmtc-285m',
          preference: 'balanced',
        }),
      }),
    );
    expect(rerouteRes.status).toBe(200);
    const rerouteJson = await rerouteRes.json();
    expect(rerouteJson.preference).toBe('balanced');
    expect(rerouteJson.result.primaryOptions.length).toBeGreaterThan(0);
    for (const option of rerouteJson.result.primaryOptions) {
      expect(
        option.legs.some((leg: { routeId?: string }) => leg.routeId === 'bmtc-285m'),
      ).toBe(false);
    }
  });
});

describe('apiClient.ts', () => {
  it('calls typed endpoints cleanly and parses error payloads', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url === 'http://localhost:3000/api/stops') {
        return new Response(
          JSON.stringify({ stops: CORRIDOR_STOPS, source: 'local' }),
          { status: 200 },
        );
      }

      if (url.startsWith('http://localhost:3000/api/stops?')) {
        return new Response(
          JSON.stringify({
            nearbyStops: [
              {
                stop: CORRIDOR_STOPS[0],
                rawKm: 0.2,
                walkKm: 0.27,
                walkMins: 4,
                routes: [CORRIDOR_ROUTES[0]],
                requiresConnector: false,
              },
            ],
            outsideCorridor: false,
            nearestKm: 0.2,
          }),
          { status: 200 },
        );
      }

      if (url === 'http://localhost:3000/api/routes') {
        const hydratedRoutes = CORRIDOR_ROUTES.map((route) => ({
          ...route,
          stops: CORRIDOR_ROUTE_STOPS.filter((rs) => rs.route_id === route.id)
            .sort((a, b) => a.stop_sequence - b.stop_sequence)
            .map((rs) => ({
              stop_sequence: rs.stop_sequence,
              mins_from_start: rs.mins_from_start,
              distance_from_start_km: rs.distance_from_start_km,
              stop: CORRIDOR_STOPS.find((s) => s.id === rs.stop_id)!,
            })),
        }));

        return new Response(
          JSON.stringify({
            routes: hydratedRoutes,
            hubWalkEdges: HUB_WALK_EDGES,
            presets: CORRIDOR_PRESETS,
          }),
          { status: 200 },
        );
      }

      if (url === 'http://localhost:3000/api/plan' && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            result: {
              originStop: CORRIDOR_STOPS[0],
              destinationStop: CORRIDOR_STOPS[1],
              primaryOptions: [],
              fallbackOptions: [],
            },
            preference: 'cheapest',
          }),
          { status: 200 },
        );
      }

      if (url === 'http://localhost:3000/api/reroute' && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            error: 'Unknown currentStopId: missing',
            code: 'UNKNOWN_STOP',
          }),
          { status: 404 },
        );
      }

      return new Response('Not found', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const stops = await fetchStops('http://localhost:3000');
    expect(stops).toHaveLength(25);

    const nearby = await fetchNearbyStops(
      13.0358,
      77.597,
      4,
      'http://localhost:3000/',
    );
    expect(nearby.outsideCorridor).toBe(false);
    expect(nearby.nearbyStops).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/api/stops?lat=13.0358&lng=77.597&limit=4',
      expect.objectContaining({ method: 'GET' }),
    );

    const routesRes = await fetchRoutes('http://localhost:3000');
    expect(routesRes.routes).toHaveLength(12);
    expect(routesRes.hubWalkEdges).toHaveLength(2);

    const network = await buildTransitNetworkFromApi('http://localhost:3000');
    expect(network.stops).toHaveLength(25);
    expect(network.routes).toHaveLength(12);
    expect(network.routeStops).toHaveLength(CORRIDOR_ROUTE_STOPS.length);
    expect(network.hubWalkEdges).toHaveLength(2);
    expect(network.presets).toHaveLength(CORRIDOR_PRESETS.length);

    const planned = await planJourney(
      {
        originStopId: 'svit-gate',
        destinationStopId: 'majestic-bus',
        preference: 'cheapest',
      },
      'http://localhost:3000',
    );
    expect(planned.preference).toBe('cheapest');

    await expect(
      rerouteJourney(
        {
          currentStopId: 'missing',
          destinationStopId: 'majestic-bus',
          missedRouteId: 'bmtc-285m',
        },
        'http://localhost:3000',
      ),
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 404,
      code: 'UNKNOWN_STOP',
      message: 'Unknown currentStopId: missing',
    } satisfies Partial<ApiClientError>);
  });

  it('POST /api/plan and GET /api/stops return time-based departures for chosen departureTime and reject invalid times', async () => {
    const dayPlanRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originStopId: 'hebbal',
          destinationStopId: 'majestic-bus',
          preference: 'balanced',
          departureTime: '08:30',
        }),
      }),
    );
    expect(dayPlanRes.status).toBe(200);
    const dayPlanJson = await dayPlanRes.json();
    expect(dayPlanJson.departureMins).toBe(510);
    expect(dayPlanJson.departureTimeLabel).toBe('8:30 AM');
    expect(dayPlanJson.result.primaryOptions.length).toBeGreaterThan(0);
    expect(dayPlanJson.result.primaryOptions[0].departAtLabel).toBeTruthy();

    // Residential corridor at 01:30 AM (SVIT Gate -> Yelahanka New Town) should be after_hours
    const nightPlanRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originStopId: 'svit-gate',
          destinationStopId: 'yelahanka-new-town',
          departureTime: '01:30',
        }),
      }),
    );
    expect(nightPlanRes.status).toBe(200);
    const nightPlanJson = await nightPlanRes.json();
    expect(nightPlanJson.result.primaryOptions[0].serviceStatus).toBe('after_hours');

    const badTimeRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originStopId: 'hebbal',
          destinationStopId: 'majestic-bus',
          departureTime: '99:99',
        }),
      }),
    );
    expect(badTimeRes.status).toBe(400);

    const stopDetailTimeRes = await getStops(
      new Request('http://localhost/api/stops?stopId=hebbal&departureTime=08:30'),
    );
    expect(stopDetailTimeRes.status).toBe(200);
    const stopDetailJson = await stopDetailTimeRes.json();
    expect(stopDetailJson.departureTimeLabel).toBe('8:30 AM');
    expect(stopDetailJson.upcomingDepartures.length).toBeGreaterThan(0);

    // City-wide direct bus coverage: Rajanukunte -> Yelahanka New Town at 19:35 returns >= 4 active direct buses
    const rjkPlanRes = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originStopId: 'rajanukunte',
          destinationStopId: 'yelahanka-new-town',
          preference: 'balanced',
          departureTime: '19:35',
        }),
      }),
    );
    expect(rjkPlanRes.status).toBe(200);
    const rjkPlanJson = await rjkPlanRes.json();
    const activeDirects = rjkPlanJson.result.primaryOptions.filter(
      (o: { tier: string; serviceStatus?: string }) =>
        o.tier === 'direct' && o.serviceStatus !== 'after_hours',
    );
    expect(activeDirects.length).toBeGreaterThanOrEqual(4);

    // Road-path API snaps metro straight & handles valid bus waypoints cleanly
    const roadRes = await postRoadPath(
      new Request('http://localhost/api/road-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          legs: [
            {
              key: 'test-metro',
              mode: 'metro',
              points: [
                { lat: 12.9782, lng: 77.5722 },
                { lat: 12.9786, lng: 77.6388 },
              ],
            },
          ],
        }),
      }),
    );
    expect(roadRes.status).toBe(200);
    const roadJson = await roadRes.json();
    expect(roadJson.paths[0].coordinates).toHaveLength(2);
  });

  it('decodes Google polylines and parses live Google Routes API TRANSIT responses with clean fallback', async () => {
    // Known encoded polyline from Google docs
    const decoded = decodeGooglePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(decoded.length).toBe(3);
    expect(decoded[0][0]).toBeCloseTo(38.5, 4);
    expect(decoded[0][1]).toBeCloseTo(-120.2, 4);

    // Without API key -> clean empty fallback
    const noKeyRes = await fetchGoogleTransitOptions({
      origin: { lat: 13.1731, lng: 77.5643 },
      destination: { lat: 13.0959, lng: 77.5791 },
      preference: 'balanced',
      apiKey: '',
    });
    expect(noKeyRes.usedGoogle).toBe(false);
    expect(noKeyRes.options).toEqual([]);

    // With mocked Google Routes API TRANSIT response
    const mockGoogleFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          routes: [
            {
              duration: '1560s',
              distanceMeters: 9800,
              legs: [
                {
                  steps: [
                    {
                      travelMode: 'WALK',
                      distanceMeters: 180,
                      staticDuration: '120s',
                      polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' },
                      startLocation: { latLng: { latitude: 13.1731, longitude: 77.5643 } },
                      endLocation: { latLng: { latitude: 13.1725, longitude: 77.5641 } },
                    },
                    {
                      travelMode: 'TRANSIT',
                      distanceMeters: 9620,
                      staticDuration: '1440s',
                      polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
                      transitDetails: {
                        stopDetails: {
                          departureStop: {
                            name: 'Rajanukunte',
                            location: { latLng: { latitude: 13.1731, longitude: 77.5643 } },
                          },
                          departureTime: '2026-12-16T14:25:00Z',
                          arrivalStop: {
                            name: 'Yelahanka New Town',
                            location: { latLng: { latitude: 13.0959, longitude: 77.5791 } },
                          },
                          arrivalTime: '2026-12-16T14:49:00Z',
                        },
                        headsign: 'Kempegowda Bus Station',
                        stopCount: 14,
                        transitLine: {
                          name: 'BMTC 285-M',
                          nameShort: '285-M',
                          vehicle: { type: 'BUS' },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    });

    vi.stubGlobal('fetch', mockGoogleFetch);
    const liveRes = await fetchGoogleTransitOptions({
      origin: { lat: 13.1731, lng: 77.5643 },
      destination: { lat: 13.0959, lng: 77.5791 },
      preference: 'balanced',
      apiKey: 'test-google-key',
    });

    expect(liveRes.usedGoogle).toBe(true);
    expect(liveRes.options).toHaveLength(1);
    const opt = liveRes.options[0];
    expect(opt.title).toBe('Direct BMTC 285-M');
    expect(opt.totalDurationMins).toBe(26);
    expect(opt.totalFareInr).toBe(25);
    expect(opt.departAtLabel).toBe('7:55 PM');
    expect(opt.arriveAtLabel).toBe('8:19 PM');
    const transitLeg = opt.legs.find((l) => l.mode === 'bus');
    expect(transitLeg?.stopCount).toBe(14);
    expect(transitLeg?.pathCoords).toHaveLength(3);
  });

  it('tracks ride affiliate clicks/impressions via POST /api/monetize while keeping GET /api/monetize locked behind PARTNER_ADMIN_KEY', async () => {
    const uberUrl = buildUberDeepLink(
      { lat: 13.1731, lng: 77.5643 },
      { lat: 13.0959, lng: 77.5791 },
      'Rajanukunte',
      'Yelahanka New Town',
      'uber-client-test-123',
    );
    expect(uberUrl).toContain('client_id=uber-client-test-123');

    const sponsor = pickContextualSponsor({
      originLabel: 'Rajanukunte',
      destinationLabel: 'Yelahanka New Town',
      olaHref: 'https://book.olacabs.com/',
    });
    expect(sponsor.badge).toContain('Sponsored');
    expect(sponsor.href).not.toBe('/partners');

    // Public click/impression ingestion succeeds without revealing revenue data
    const postRes = await postMonetize(
      new Request('http://localhost/api/monetize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'rapido',
          eventType: 'click',
          placement: 'route_comparison',
          originLabel: 'Rajanukunte',
          destinationLabel: 'Yelahanka New Town',
          estimatedFareInr: 120,
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const postJson = await postRes.json();
    expect(postJson.ok).toBe(true);
    expect(postJson.summary).toBeUndefined();
    expect(postJson.event).toBeUndefined();

    // Unauthenticated GET must fail closed with 401
    vi.stubEnv('PARTNER_ADMIN_KEY', 'super-secret-owner-key');
    const unauthGetRes = await getMonetize(new Request('http://localhost/api/monetize'));
    expect(unauthGetRes.status).toBe(401);

    // Wrong key rejected
    const badAuthRes = await postMonetizeAuth(
      new Request('http://localhost/api/monetize/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'wrong-key' }),
      }),
    );
    expect(badAuthRes.status).toBe(401);

    // Correct key sets signed HttpOnly cookie and unlocks GET telemetry
    const goodAuthRes = await postMonetizeAuth(
      new Request('http://localhost/api/monetize/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'super-secret-owner-key' }),
      }),
    );
    expect(goodAuthRes.status).toBe(200);
    const cookiePair = goodAuthRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    expect(cookiePair).toContain('blrgo_partner_admin=');

    const authGetRes = await getMonetize(
      new Request('http://localhost/api/monetize', {
        headers: { cookie: cookiePair },
      }),
    );
    expect(authGetRes.status).toBe(200);
    const getJson = await authGetRes.json();
    expect(getJson.summary.totalClicks).toBeGreaterThanOrEqual(1);
    expect(getJson.summary.byProvider.rapido.clicks).toBeGreaterThanOrEqual(1);

    const logoutRes = await deleteMonetizeAuth();
    expect(logoutRes.status).toBe(200);
  });

  it('strips internal BMTC backend depot tags from visible bus route numbers', async () => {
    expect(cleanBmtcRouteCode('285-MC YSTF-NES-DBP', 'bus')).toBe('285-MC');
    expect(cleanBmtcRouteCode('285 BELF-HBLB-DBP', 'bus')).toBe('285');
    expect(cleanBmtcRouteCode('BC-3A D27G-BMS', 'bus')).toBe('BC-3A');
    expect(cleanBmtcRouteCode('GREEN-LINE', 'metro')).toBe('GREEN-LINE');

    const res = await postPlan(
      new Request('http://localhost/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originStopId: 'rajanukunte',
          destinationStopId: 'yelahanka-new-town',
          departureTime: '19:45',
          preference: 'balanced',
        }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const busLegs = json.result.primaryOptions.flatMap(
      (opt: { legs: Array<{ mode: string; routeCode?: string }> }) =>
        opt.legs.filter((l) => l.mode === 'bus' && l.routeCode),
    );
    expect(busLegs.length).toBeGreaterThan(0);
    for (const leg of busLegs) {
      expect(leg.routeCode).not.toContain(' ');
    }
    const directCodes = json.result.primaryOptions
      .filter((o: { tier: string }) => o.tier === 'direct')
      .map((o: { legs: Array<{ routeCode?: string }> }) => o.legs[0]?.routeCode);
    expect(new Set(directCodes).size).toBe(directCodes.length);
  });
});
