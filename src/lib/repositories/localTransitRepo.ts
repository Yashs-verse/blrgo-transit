import {
  CORRIDOR_PRESETS,
  CORRIDOR_ROUTE_STOPS,
  CORRIDOR_ROUTES,
  CORRIDOR_STOPS,
  HUB_WALK_EDGES,
} from '@/data/transitData';
import type { TransitNetwork } from '@/types/transit';
import type { TransitRepository } from './transitRepository';

function buildNormalizedLocalNetwork(): TransitNetwork {
  const stopIds = new Set(CORRIDOR_STOPS.map((s) => s.id));
  const routeIds = new Set(CORRIDOR_ROUTES.map((r) => r.id));

  const stops = CORRIDOR_STOPS.map((stop) => ({
    ...stop,
    aliases: [...stop.aliases],
  }));

  const routes = CORRIDOR_ROUTES.map((route) => ({ ...route }));

  const routeStops = CORRIDOR_ROUTE_STOPS.filter(
    (rs) => routeIds.has(rs.route_id) && stopIds.has(rs.stop_id),
  )
    .map((rs) => ({ ...rs }))
    .sort((a, b) => {
      if (a.route_id !== b.route_id) {
        return a.route_id.localeCompare(b.route_id);
      }
      return a.stop_sequence - b.stop_sequence;
    });

  const hubWalkEdges = HUB_WALK_EDGES.filter(
    (edge) => stopIds.has(edge.from_stop_id) && stopIds.has(edge.to_stop_id),
  ).map((edge) => ({ ...edge }));

  const presets = CORRIDOR_PRESETS.filter(
    (preset) =>
      stopIds.has(preset.origin_stop_id) && stopIds.has(preset.destination_stop_id),
  ).map((preset) => ({ ...preset }));

  return {
    stops,
    routes,
    routeStops,
    hubWalkEdges,
    presets,
  };
}

/**
 * Phase 1 local repository adapter returning the curated North-to-Central Bengaluru network.
 */
export const localTransitRepo: TransitRepository = {
  async getNetwork(): Promise<TransitNetwork> {
    return buildNormalizedLocalNetwork();
  },
};
