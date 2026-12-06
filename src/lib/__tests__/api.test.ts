import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as getRoutes } from '@/app/api/routes/route';
import { GET as getStops } from '@/app/api/stops/route';
import { POST as postPlan } from '@/app/api/plan/route';
import { POST as postReroute } from '@/app/api/reroute/route';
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
    expect(network.stops).toHaveLength(25);
    expect(network.routes).toHaveLength(12);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Simulated Supabase outage'),
    );
  });
});

describe('Next.js App Router /api/* endpoints', () => {
  it('GET /api/stops returns all 25 stops without coords, sorts nearby stops with coords, and validates invalid inputs', async () => {
    const allRes = await getStops(new Request('http://localhost/api/stops'));
    expect(allRes.status).toBe(200);
    const allJson = await allRes.json();
    expect(allJson.stops).toHaveLength(25);
    expect(allJson.source).toBe('local');

    // Near Hebbal (13.0358, 77.5970)
    const nearbyRes = await getStops(
      new Request('http://localhost/api/stops?lat=13.0358&lng=77.5970&limit=3'),
    );
    expect(nearbyRes.status).toBe(200);
    const nearbyJson = await nearbyRes.json();
    expect(nearbyJson.nearbyStops).toHaveLength(3);
    expect(nearbyJson.nearbyStops[0].stop.id).toBe('hebbal');
    expect(nearbyJson.nearbyStops[0].rawKm).toBeLessThanOrEqual(
      nearbyJson.nearbyStops[1].rawKm,
    );
    expect(nearbyJson.outsideCorridor).toBe(false);
    expect(nearbyJson.nearestKm).toBeLessThan(0.5);

    // Far outside Bengaluru corridor
    const farRes = await getStops(
      new Request('http://localhost/api/stops?lat=12.5000&lng=77.5000'),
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

  it('GET /api/routes returns 12 routes with ordered stops, hubWalkEdges, and presets', async () => {
    const res = await getRoutes(new Request('http://localhost/api/routes'));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.routes).toHaveLength(12);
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

  it('POST /api/plan validates payloads and returns Public-Transport-First tiered journeys', async () => {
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
});
