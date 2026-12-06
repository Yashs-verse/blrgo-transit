import { NextResponse } from 'next/server';
import { getTransitNetwork } from '@/lib/repositories/transitRepository';
import type { RouteStop, Stop } from '@/types/transit';

export interface HydratedRouteStop {
  stop_sequence: number;
  mins_from_start: number;
  distance_from_start_km: number;
  stop: Stop;
}

export async function GET(request?: Request) {
  if (request) {
    // Access request URL so Next.js 16 Cache Components evaluates routes at request time.
    void request.url;
  }

  const network = await getTransitNetwork();
  const stopsById = new Map<string, Stop>(
    network.stops.map((stop) => [stop.id, stop]),
  );

  const routeStopsByRouteId = new Map<string, RouteStop[]>();
  for (const rs of network.routeStops) {
    const existing = routeStopsByRouteId.get(rs.route_id) ?? [];
    existing.push(rs);
    routeStopsByRouteId.set(rs.route_id, existing);
  }

  const hydratedRoutes = network.routes.map((route) => {
    const orderedStops = [...(routeStopsByRouteId.get(route.id) ?? [])].sort(
      (a, b) => a.stop_sequence - b.stop_sequence,
    );

    const stops: HydratedRouteStop[] = [];
    for (const rs of orderedStops) {
      const stop = stopsById.get(rs.stop_id);
      if (!stop) continue;
      stops.push({
        stop_sequence: rs.stop_sequence,
        mins_from_start: rs.mins_from_start,
        distance_from_start_km: rs.distance_from_start_km,
        stop,
      });
    }

    return {
      ...route,
      stops,
    };
  });

  return NextResponse.json(
    {
      routes: hydratedRoutes,
      hubWalkEdges: network.hubWalkEdges,
      presets: network.presets,
    },
    { status: 200 },
  );
}
