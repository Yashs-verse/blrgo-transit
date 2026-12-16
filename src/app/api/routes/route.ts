import { NextResponse } from 'next/server';
import { getTransitGraph } from '@/lib/repositories/transitRepository';
import type { Stop } from '@/types/transit';

export interface HydratedRouteStop {
  stop_sequence: number;
  mins_from_start: number;
  distance_from_start_km: number;
  stop: Stop;
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;

  const stopIdParam = searchParams.get('stopId')?.trim() || '';
  const queryParam = searchParams.get('q')?.trim().toLowerCase() || '';
  const limitParam = searchParams.get('limit');
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(limitParam ?? '40', 10) || 40),
  );

  const graph = await getTransitGraph();

  let targetRoutes = graph.network.routes;
  if (stopIdParam) {
    const rids = new Set(graph.stopToRouteIds.get(stopIdParam) ?? []);
    targetRoutes = targetRoutes.filter((r) => rids.has(r.id));
  } else if (queryParam) {
    targetRoutes = targetRoutes.filter(
      (r) =>
        r.code.toLowerCase().includes(queryParam) ||
        r.name.toLowerCase().includes(queryParam),
    );
  }

  const slicedRoutes = targetRoutes.slice(0, limit);

  const hydratedRoutes = slicedRoutes.map((route) => {
    const orderedStops = graph.routeStopsByRouteId.get(route.id) ?? [];
    const stops: HydratedRouteStop[] = [];
    for (const rs of orderedStops) {
      const stop = graph.stopsById.get(rs.stop_id);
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
      totalRoutes: graph.network.routes.length,
      hubWalkEdges: graph.network.hubWalkEdges,
      presets: graph.network.presets,
    },
    { status: 200 },
  );
}
