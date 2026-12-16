import { cacheLife } from 'next/cache';
import { LiveTransitLoader } from '@/components/LiveTransitLoader';
import { getTransitGraph } from '@/lib/repositories/transitRepository';
import type { TransitNetwork } from '@/types/transit';

export default async function HomePage() {
  'use cache';
  cacheLife('hours');

  const graph = await getTransitGraph();

  // Keep SSR payload tiny (<30 KB): send major Metro & interchange hubs;
  // full 5,000+ stops & 8,500+ routes are queried on-demand via /api/stops, /api/geocode, and /api/plan.
  const initialHubStops = graph.network.stops
    .filter((stop) => {
      if (stop.is_metro_interchange) return true;
      const degree = (graph.stopToRouteIds.get(stop.id) ?? []).length;
      return stop.is_interchange && degree >= 80;
    })
    .slice(0, 140);

  const initialNetwork: TransitNetwork = {
    stops: initialHubStops,
    routes: [],
    routeStops: [],
    hubWalkEdges: graph.network.hubWalkEdges,
    presets: graph.network.presets,
  };

  return <LiveTransitLoader initialNetwork={initialNetwork} />;
}
