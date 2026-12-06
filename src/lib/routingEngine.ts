import {
  computeWalkDistanceKm,
  computeWalkMinutes,
  estimateRapidoBikeFareInr,
  estimateRtaAutoMeterFareInr,
  estimateTransitFareInr,
  estimateUberCabFareInr,
  haversineDistanceKm,
  isValidLatLng,
} from '@/lib/geo';
import type {
  CoPilotStep,
  HubWalkEdge,
  JourneyLeg,
  JourneyOption,
  JourneySearchResult,
  JourneyTier,
  LatLngPoint,
  NearbyStopResult,
  Route,
  RouteFilterMode,
  RouteStop,
  Stop,
  TransitNetwork,
} from '@/types/transit';

const WALK_COLOR_HEX = '#64748B';
const CONNECTOR_COLOR_HEX = '#D97706';
const SAME_HUB_TRANSFER_WALK_MINS = 2;

export interface TransitGraph {
  network: TransitNetwork;
  stopsById: Map<string, Stop>;
  routesById: Map<string, Route>;
  routeStopsByRouteId: Map<string, RouteStop[]>;
  stopToRouteIds: Map<string, string[]>;
  hubWalksByFromStopId: Map<string, HubWalkEdge[]>;
}

export interface PlanJourneysParams {
  originStopId?: string;
  destinationStopId?: string;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  filter: RouteFilterMode;
  graph: TransitGraph;
  excludeRouteIds?: string[];
}

export interface RerouteFromStopParams {
  currentStopId: string;
  destinationStopId: string;
  missedRouteId: string;
  filter: RouteFilterMode;
  graph: TransitGraph;
}

/**
 * Builds an indexed in-memory transit graph with bidirectional hub walk edges.
 */
export function buildTransitGraph(network: TransitNetwork): TransitGraph {
  const stopsById = new Map<string, Stop>();
  for (const stop of network.stops) {
    stopsById.set(stop.id, stop);
  }

  const routesById = new Map<string, Route>();
  for (const route of network.routes) {
    routesById.set(route.id, route);
  }

  const routeStopsByRouteId = new Map<string, RouteStop[]>();
  for (const rs of network.routeStops) {
    if (!routesById.has(rs.route_id) || !stopsById.has(rs.stop_id)) {
      continue;
    }
    const list = routeStopsByRouteId.get(rs.route_id) ?? [];
    list.push(rs);
    routeStopsByRouteId.set(rs.route_id, list);
  }

  for (const [routeId, list] of routeStopsByRouteId.entries()) {
    list.sort((a, b) => a.stop_sequence - b.stop_sequence);
    routeStopsByRouteId.set(routeId, list);
  }

  const stopToRouteIds = new Map<string, string[]>();
  for (const route of network.routes) {
    const orderedStops = routeStopsByRouteId.get(route.id) ?? [];
    for (const rs of orderedStops) {
      const existing = stopToRouteIds.get(rs.stop_id) ?? [];
      if (!existing.includes(route.id)) {
        existing.push(route.id);
        stopToRouteIds.set(rs.stop_id, existing);
      }
    }
  }

  const hubWalksByFromStopId = new Map<string, HubWalkEdge[]>();
  const addDirectedHubEdge = (edge: HubWalkEdge) => {
    if (!stopsById.has(edge.from_stop_id) || !stopsById.has(edge.to_stop_id)) {
      return;
    }
    const list = hubWalksByFromStopId.get(edge.from_stop_id) ?? [];
    if (!list.some((item) => item.to_stop_id === edge.to_stop_id)) {
      list.push(edge);
      hubWalksByFromStopId.set(edge.from_stop_id, list);
    }
  };

  for (const edge of network.hubWalkEdges) {
    addDirectedHubEdge({ ...edge });
    addDirectedHubEdge({
      from_stop_id: edge.to_stop_id,
      to_stop_id: edge.from_stop_id,
      distance_meters: edge.distance_meters,
      walk_mins: edge.walk_mins,
      guidance: edge.guidance,
    });
  }

  return {
    network,
    stopsById,
    routesById,
    routeStopsByRouteId,
    stopToRouteIds,
    hubWalksByFromStopId,
  };
}

/**
 * Finds nearest corridor stops sorted by straight-line distance with 1.35x walk estimates.
 */
export function findNearbyStops(
  point: LatLngPoint,
  network: TransitNetwork,
  limit = 5,
): NearbyStopResult[] {
  if (!isValidLatLng(point.lat, point.lng) || limit <= 0) {
    return [];
  }

  const routesById = new Map(network.routes.map((r) => [r.id, r]));
  const stopRoutesMap = new Map<string, Route[]>();

  for (const rs of network.routeStops) {
    const route = routesById.get(rs.route_id);
    if (!route) continue;
    const list = stopRoutesMap.get(rs.stop_id) ?? [];
    if (!list.some((r) => r.id === route.id)) {
      list.push(route);
      stopRoutesMap.set(rs.stop_id, list);
    }
  }

  const results: NearbyStopResult[] = network.stops.map((stop) => {
    const rawKm = haversineDistanceKm(point, { lat: stop.lat, lng: stop.lng });
    return {
      stop,
      rawKm,
      walkKm: computeWalkDistanceKm(rawKm),
      walkMins: computeWalkMinutes(rawKm),
      routes: stopRoutesMap.get(stop.id) ?? [],
      requiresConnector: rawKm > 1.0,
    };
  });

  results.sort((a, b) => a.rawKm - b.rawKm || a.stop.id.localeCompare(b.stop.id));
  return results.slice(0, limit);
}

function formatModeLabel(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return `BMTC ${leg.routeCode ?? ''}`.trim();
  }
  if (leg.mode === 'metro') {
    if (leg.routeCode === 'GREEN-LINE') return 'Metro Green';
    if (leg.routeCode === 'PURPLE-LINE') return 'Metro Purple';
    return `Metro ${leg.routeCode ?? ''}`.trim();
  }
  if (leg.mode === 'walk') {
    return `Walk ${leg.durationMins}m`;
  }
  const shortProvider = leg.providerName?.split(' ')[0] ?? 'Connector';
  return `${shortProvider} ${leg.durationMins}m`;
}

function buildModeChain(legs: JourneyLeg[]): string[] {
  return legs.map(formatModeLabel);
}

function getPrimaryRouteCode(option: JourneyOption): string {
  const firstTransit = option.legs.find((l) => l.routeCode);
  return firstTransit?.routeCode ?? option.legs[0]?.providerName ?? option.title;
}

function getBalancedScore(option: JourneyOption): number {
  return option.totalDurationMins + option.totalFareInr * 0.5 + option.transferCount * 10;
}

function compareWithinTier(
  a: JourneyOption,
  b: JourneyOption,
  filter: RouteFilterMode,
): number {
  if (filter === 'cheapest') {
    if (a.totalFareInr !== b.totalFareInr) {
      return a.totalFareInr - b.totalFareInr;
    }
  } else if (filter === 'balanced') {
    const scoreDiff = getBalancedScore(a) - getBalancedScore(b);
    if (Math.abs(scoreDiff) > 1e-6) {
      return scoreDiff;
    }
  } else if (filter === 'fewest_transfers') {
    if (a.transferCount !== b.transferCount) {
      return a.transferCount - b.transferCount;
    }
  }

  return (
    a.transferCount - b.transferCount ||
    a.totalFareInr - b.totalFareInr ||
    a.totalDurationMins - b.totalDurationMins ||
    getPrimaryRouteCode(a).localeCompare(getPrimaryRouteCode(b)) ||
    a.id.localeCompare(b.id)
  );
}

const TIER_PRIORITY: Record<JourneyTier, number> = {
  direct: 0,
  transfer_1: 1,
  smart_hybrid: 2,
  fallback: 3,
};

function sortPrimaryOptions(
  options: JourneyOption[],
  filter: RouteFilterMode,
): JourneyOption[] {
  return [...options].sort((a, b) => {
    const tierDiff = TIER_PRIORITY[a.tier] - TIER_PRIORITY[b.tier];
    if (tierDiff !== 0) {
      return tierDiff;
    }
    return compareWithinTier(a, b, filter);
  });
}

function createTransitLeg(
  route: Route,
  orderedRouteStops: RouteStop[],
  origIdx: number,
  destIdx: number,
  graph: TransitGraph,
  fareOverride?: number,
): JourneyLeg {
  const origRs = orderedRouteStops[origIdx];
  const destRs = orderedRouteStops[destIdx];
  const fromStop = graph.stopsById.get(origRs.stop_id)!;
  const toStop = graph.stopsById.get(destRs.stop_id)!;

  const intermediateStops: Stop[] = [];
  if (origIdx < destIdx) {
    for (let i = origIdx + 1; i < destIdx; i += 1) {
      const s = graph.stopsById.get(orderedRouteStops[i].stop_id);
      if (s) intermediateStops.push(s);
    }
  } else {
    for (let i = origIdx - 1; i > destIdx; i -= 1) {
      const s = graph.stopsById.get(orderedRouteStops[i].stop_id);
      if (s) intermediateStops.push(s);
    }
  }

  const durationMins = Math.max(
    1,
    Math.round(Math.abs(destRs.mins_from_start - origRs.mins_from_start)),
  );
  const distanceKm = Number(
    Math.abs(destRs.distance_from_start_km - origRs.distance_from_start_km).toFixed(2),
  );
  const fareInr = fareOverride ?? estimateTransitFareInr(route.service_tier, distanceKm);
  const stopCount = intermediateStops.length + 1;
  const instruction =
    route.mode === 'metro'
      ? `Take Namma Metro ${route.code} from ${fromStop.name} to ${toStop.name} (${stopCount} ${stopCount === 1 ? 'stop' : 'stops'}, ~${durationMins} mins).`
      : `Board BMTC ${route.code} at ${fromStop.name} towards ${toStop.name} (${stopCount} ${stopCount === 1 ? 'stop' : 'stops'}, ~${durationMins} mins).`;

  return {
    mode: route.mode,
    routeId: route.id,
    routeCode: route.code,
    routeName: route.name,
    serviceTier: route.service_tier,
    colorHex: route.color_hex,
    fromStopId: fromStop.id,
    fromName: fromStop.name,
    toStopId: toStop.id,
    toName: toStop.name,
    fromLatLng: { lat: fromStop.lat, lng: fromStop.lng },
    toLatLng: { lat: toStop.lat, lng: toStop.lng },
    intermediateStops,
    durationMins,
    distanceKm,
    fareInr,
    instruction,
    landmarkCue: fromStop.landmark,
    headwayMins: route.headway_mins,
  };
}

function createWalkLeg(params: {
  fromStopId?: string;
  fromName: string;
  toStopId?: string;
  toName: string;
  fromLatLng: LatLngPoint;
  toLatLng: LatLngPoint;
  distanceKm: number;
  durationMins: number;
  instruction: string;
  landmarkCue?: string;
}): JourneyLeg {
  return {
    mode: 'walk',
    colorHex: WALK_COLOR_HEX,
    fromStopId: params.fromStopId,
    fromName: params.fromName,
    toStopId: params.toStopId,
    toName: params.toName,
    fromLatLng: params.fromLatLng,
    toLatLng: params.toLatLng,
    intermediateStops: [],
    durationMins: Math.max(1, Math.round(params.durationMins)),
    distanceKm: Number(Math.max(0, params.distanceKm).toFixed(2)),
    fareInr: 0,
    instruction: params.instruction,
    landmarkCue: params.landmarkCue,
  };
}

function createConnectorLeg(params: {
  providerName: string;
  fromStopId?: string;
  fromName: string;
  toStopId?: string;
  toName: string;
  fromLatLng: LatLngPoint;
  toLatLng: LatLngPoint;
  distanceKm: number;
  durationMins: number;
  fareInr: number;
  instruction: string;
  landmarkCue?: string;
}): JourneyLeg {
  return {
    mode: 'connector',
    colorHex: CONNECTOR_COLOR_HEX,
    fromStopId: params.fromStopId,
    fromName: params.fromName,
    toStopId: params.toStopId,
    toName: params.toName,
    fromLatLng: params.fromLatLng,
    toLatLng: params.toLatLng,
    intermediateStops: [],
    durationMins: Math.max(1, Math.round(params.durationMins)),
    distanceKm: Number(Math.max(0, params.distanceKm).toFixed(2)),
    fareInr: Math.round(params.fareInr),
    instruction: params.instruction,
    landmarkCue: params.landmarkCue,
    providerName: params.providerName,
  };
}

function findDirectRouteMatches(
  fromStopId: string,
  toStopId: string,
  graph: TransitGraph,
  excluded: Set<string>,
): Array<{ route: Route; leg: JourneyLeg }> {
  const matches: Array<{ route: Route; leg: JourneyLeg }> = [];

  for (const route of graph.network.routes) {
    if (excluded.has(route.id)) continue;
    const ordered = graph.routeStopsByRouteId.get(route.id);
    if (!ordered) continue;

    const origIdx = ordered.findIndex((rs) => rs.stop_id === fromStopId);
    const destIdx = ordered.findIndex((rs) => rs.stop_id === toStopId);
    if (origIdx === -1 || destIdx === -1 || origIdx === destIdx) continue;
    if (origIdx > destIdx && !route.is_bidirectional) continue;

    matches.push({
      route,
      leg: createTransitLeg(route, ordered, origIdx, destIdx, graph),
    });
  }

  return matches;
}

function resolveEndpointStop(
  stopId: string | undefined,
  point: LatLngPoint | undefined,
  graph: TransitGraph,
): Stop | null {
  if (stopId) {
    return graph.stopsById.get(stopId) ?? null;
  }
  if (point && isValidLatLng(point.lat, point.lng)) {
    return findNearbyStops(point, graph.network, 1)[0]?.stop ?? null;
  }
  return null;
}

function finalizeOption(params: {
  id: string;
  tier: JourneyTier;
  title: string;
  legs: JourneyLeg[];
  transferCount: number;
  extraWaitMins?: number;
  directCabFareInr: number;
  connectorReason?: string;
}): JourneyOption {
  const totalFareInr = params.legs.reduce((sum, leg) => sum + leg.fareInr, 0);
  const legDurationSum = params.legs.reduce((sum, leg) => sum + leg.durationMins, 0);
  const totalDurationMins = legDurationSum + (params.extraWaitMins ?? 0);

  return {
    id: params.id,
    tier: params.tier,
    title: params.title,
    legs: params.legs,
    totalFareInr,
    totalDurationMins,
    transferCount: params.transferCount,
    modeChain: buildModeChain(params.legs),
    savingsVsCabInr: Math.max(0, params.directCabFareInr - totalFareInr),
    directCabFareInr: params.directCabFareInr,
    connectorReason: params.connectorReason,
  };
}

function buildWalkAccessEgressLegs(params: {
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  originStop: Stop;
  destinationStop: Stop;
}): {
  accessRawKm: number;
  egressRawKm: number;
  accessWalkLeg: JourneyLeg | null;
  egressWalkLeg: JourneyLeg | null;
} {
  const accessRawKm =
    params.originPoint && isValidLatLng(params.originPoint.lat, params.originPoint.lng)
      ? haversineDistanceKm(params.originPoint, {
          lat: params.originStop.lat,
          lng: params.originStop.lng,
        })
      : 0;

  const egressRawKm =
    params.destinationPoint &&
    isValidLatLng(params.destinationPoint.lat, params.destinationPoint.lng)
      ? haversineDistanceKm(
          { lat: params.destinationStop.lat, lng: params.destinationStop.lng },
          params.destinationPoint,
        )
      : 0;

  const accessWalkLeg =
    accessRawKm > 0.01 && params.originPoint
      ? createWalkLeg({
          fromName: 'Your Location',
          toStopId: params.originStop.id,
          toName: params.originStop.name,
          fromLatLng: params.originPoint,
          toLatLng: { lat: params.originStop.lat, lng: params.originStop.lng },
          distanceKm: computeWalkDistanceKm(accessRawKm),
          durationMins: computeWalkMinutes(accessRawKm),
          instruction: `Walk ~${computeWalkMinutes(accessRawKm)} mins (${computeWalkDistanceKm(accessRawKm).toFixed(2)} km) to ${params.originStop.name}.`,
          landmarkCue: params.originStop.landmark,
        })
      : null;

  const egressWalkLeg =
    egressRawKm > 0.01 && params.destinationPoint
      ? createWalkLeg({
          fromStopId: params.destinationStop.id,
          fromName: params.destinationStop.name,
          toName: 'Destination',
          fromLatLng: {
            lat: params.destinationStop.lat,
            lng: params.destinationStop.lng,
          },
          toLatLng: params.destinationPoint,
          distanceKm: computeWalkDistanceKm(egressRawKm),
          durationMins: computeWalkMinutes(egressRawKm),
          instruction: `Walk ~${computeWalkMinutes(egressRawKm)} mins (${computeWalkDistanceKm(egressRawKm).toFixed(2)} km) from ${params.destinationStop.name} to your destination.`,
          landmarkCue: params.destinationStop.landmark,
        })
      : null;

  return { accessRawKm, egressRawKm, accessWalkLeg, egressWalkLeg };
}

function buildOneTransferOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  graph: TransitGraph;
  excluded: Set<string>;
  accessWalkLeg: JourneyLeg | null;
  egressWalkLeg: JourneyLeg | null;
  directCabFareInr: number;
  filter: RouteFilterMode;
}): JourneyOption[] {
  const {
    originStop,
    destinationStop,
    graph,
    excluded,
    accessWalkLeg,
    egressWalkLeg,
    directCabFareInr,
    filter,
  } = params;

  const bestBySignature = new Map<string, JourneyOption>();

  const considerCandidate = (signature: string, candidate: JourneyOption) => {
    const existing = bestBySignature.get(signature);
    if (!existing || compareWithinTier(candidate, existing, filter) < 0) {
      bestBySignature.set(signature, candidate);
    }
  };

  const wrapWithAccessEgress = (coreLegs: JourneyLeg[]): JourneyLeg[] => {
    const legs: JourneyLeg[] = [];
    if (accessWalkLeg) legs.push(accessWalkLeg);
    legs.push(...coreLegs);
    if (egressWalkLeg) legs.push(egressWalkLeg);
    return legs;
  };

  // Standard 1-transfer between route1 and route2 (same stop or via HubWalkEdge)
  for (const route1 of graph.network.routes) {
    if (excluded.has(route1.id)) continue;
    const stops1 = graph.routeStopsByRouteId.get(route1.id);
    if (!stops1) continue;

    const origIdx1 = stops1.findIndex((rs) => rs.stop_id === originStop.id);
    if (origIdx1 === -1) continue;

    // Skip if route1 already serves destinationStop directly and route2 isn't needed
    const route1ServesDest = stops1.some(
      (rs, idx) =>
        rs.stop_id === destinationStop.id &&
        idx !== origIdx1 &&
        (idx > origIdx1 || route1.is_bidirectional),
    );
    if (route1ServesDest) continue;

    for (let i1 = 0; i1 < stops1.length; i1 += 1) {
      if (i1 === origIdx1) continue;
      if (i1 < origIdx1 && !route1.is_bidirectional) continue;

      const transferStop1Id = stops1[i1].stop_id;
      if (transferStop1Id === originStop.id || transferStop1Id === destinationStop.id) {
        continue;
      }
      const transferStop1 = graph.stopsById.get(transferStop1Id);
      if (!transferStop1) continue;

      // Candidate boarding stops for leg 2: same stop OR across a hub walk edge
      const transferLinks: Array<{
        boardStopId: string;
        hubEdge: HubWalkEdge | null;
      }> = [{ boardStopId: transferStop1Id, hubEdge: null }];

      for (const edge of graph.hubWalksByFromStopId.get(transferStop1Id) ?? []) {
        if (edge.to_stop_id !== originStop.id && edge.to_stop_id !== destinationStop.id) {
          transferLinks.push({ boardStopId: edge.to_stop_id, hubEdge: edge });
        }
      }

      for (const link of transferLinks) {
        for (const route2 of graph.network.routes) {
          if (route2.id === route1.id || excluded.has(route2.id)) continue;
          const stops2 = graph.routeStopsByRouteId.get(route2.id);
          if (!stops2) continue;

          // Prune redundant transfer when route2 already serves originStop directly
          const route2ServesOrigin = stops2.some((rs) => rs.stop_id === originStop.id);
          if (route2ServesOrigin) continue;

          const boardIdx2 = stops2.findIndex((rs) => rs.stop_id === link.boardStopId);
          if (boardIdx2 === -1) continue;

          const destIdx2 = stops2.findIndex((rs) => rs.stop_id === destinationStop.id);
          if (destIdx2 !== -1 && destIdx2 !== boardIdx2) {
            if (destIdx2 < boardIdx2 && !route2.is_bidirectional) continue;

            let leg1 = createTransitLeg(route1, stops1, origIdx1, i1, graph);
            let leg2 = createTransitLeg(route2, stops2, boardIdx2, destIdx2, graph);

            // Apply Namma Metro unpaid-area Green <-> Purple through-ticket fare
            if (!link.hubEdge && leg1.mode === 'metro' && leg2.mode === 'metro') {
              const combinedFare = estimateTransitFareInr(
                route2.service_tier,
                leg1.distanceKm + leg2.distanceKm,
              );
              leg1 = { ...leg1, fareInr: combinedFare };
              leg2 = {
                ...leg2,
                fareInr: 0,
                instruction: `${leg2.instruction} (Included in single Namma Metro interchange ticket).`,
              };
            }

            const coreLegs: JourneyLeg[] = [leg1];
            let extraWaitMins = Math.ceil(route2.headway_mins / 2);

            if (link.hubEdge) {
              const boardStop2 = graph.stopsById.get(link.boardStopId)!;
              coreLegs.push(
                createWalkLeg({
                  fromStopId: transferStop1.id,
                  fromName: transferStop1.name,
                  toStopId: boardStop2.id,
                  toName: boardStop2.name,
                  fromLatLng: { lat: transferStop1.lat, lng: transferStop1.lng },
                  toLatLng: { lat: boardStop2.lat, lng: boardStop2.lng },
                  distanceKm: link.hubEdge.distance_meters / 1000,
                  durationMins: link.hubEdge.walk_mins,
                  instruction: link.hubEdge.guidance,
                  landmarkCue: boardStop2.landmark,
                }),
              );
            } else {
              extraWaitMins += SAME_HUB_TRANSFER_WALK_MINS;
            }

            coreLegs.push(leg2);

            const option = finalizeOption({
              id: `t1-${route1.id}-${transferStop1Id}-${link.boardStopId}-${route2.id}`,
              tier: 'transfer_1',
              title: `${route1.code} -> ${route2.code} via ${transferStop1.name}`,
              legs: wrapWithAccessEgress(coreLegs),
              transferCount: 1,
              extraWaitMins,
              directCabFareInr,
            });

            considerCandidate(`${route1.id}::${route2.id}`, option);
          }

          // Trailing hub walk to destinationStop (e.g. Yeshwantpur -> Green -> Purple -> KR Puram -> Tin Factory)
          for (const endEdge of graph.hubWalksByFromStopId.get(destinationStop.id) ?? []) {
            const egressHubId = endEdge.to_stop_id;
            if (egressHubId === link.boardStopId || egressHubId === originStop.id) {
              continue;
            }
            const egressIdx2 = stops2.findIndex((rs) => rs.stop_id === egressHubId);
            if (egressIdx2 === -1 || egressIdx2 === boardIdx2) continue;
            if (egressIdx2 < boardIdx2 && !route2.is_bidirectional) continue;

            const egressHubStop = graph.stopsById.get(egressHubId)!;
            let leg1 = createTransitLeg(route1, stops1, origIdx1, i1, graph);
            let leg2 = createTransitLeg(route2, stops2, boardIdx2, egressIdx2, graph);

            if (!link.hubEdge && leg1.mode === 'metro' && leg2.mode === 'metro') {
              const combinedFare = estimateTransitFareInr(
                route2.service_tier,
                leg1.distanceKm + leg2.distanceKm,
              );
              leg1 = { ...leg1, fareInr: combinedFare };
              leg2 = {
                ...leg2,
                fareInr: 0,
                instruction: `${leg2.instruction} (Included in single Namma Metro interchange ticket).`,
              };
            }

            const walkToDestEdge = (
              graph.hubWalksByFromStopId.get(egressHubId) ?? []
            ).find((e) => e.to_stop_id === destinationStop.id);

            const coreLegs: JourneyLeg[] = [leg1];
            let extraWaitMins = Math.ceil(route2.headway_mins / 2);

            if (link.hubEdge) {
              const boardStop2 = graph.stopsById.get(link.boardStopId)!;
              coreLegs.push(
                createWalkLeg({
                  fromStopId: transferStop1.id,
                  fromName: transferStop1.name,
                  toStopId: boardStop2.id,
                  toName: boardStop2.name,
                  fromLatLng: { lat: transferStop1.lat, lng: transferStop1.lng },
                  toLatLng: { lat: boardStop2.lat, lng: boardStop2.lng },
                  distanceKm: link.hubEdge.distance_meters / 1000,
                  durationMins: link.hubEdge.walk_mins,
                  instruction: link.hubEdge.guidance,
                  landmarkCue: boardStop2.landmark,
                }),
              );
            } else {
              extraWaitMins += SAME_HUB_TRANSFER_WALK_MINS;
            }

            coreLegs.push(leg2);
            coreLegs.push(
              createWalkLeg({
                fromStopId: egressHubStop.id,
                fromName: egressHubStop.name,
                toStopId: destinationStop.id,
                toName: destinationStop.name,
                fromLatLng: { lat: egressHubStop.lat, lng: egressHubStop.lng },
                toLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
                distanceKm: (walkToDestEdge?.distance_meters ?? endEdge.distance_meters) / 1000,
                durationMins: walkToDestEdge?.walk_mins ?? endEdge.walk_mins,
                instruction: walkToDestEdge?.guidance ?? endEdge.guidance,
                landmarkCue: destinationStop.landmark,
              }),
            );

            const option = finalizeOption({
              id: `t1-hubend-${route1.id}-${transferStop1Id}-${route2.id}-${egressHubId}`,
              tier: 'transfer_1',
              title: `${route1.code} -> ${route2.code} + Walk via ${egressHubStop.name}`,
              legs: wrapWithAccessEgress(coreLegs),
              transferCount: 1,
              extraWaitMins,
              directCabFareInr,
            });

            considerCandidate(`${route1.id}::${route2.id}::hubend`, option);
          }
        }
      }
    }
  }

  // Hub walk + single transit leg (e.g., Tin Factory -> walk KR Puram Metro -> Purple Line)
  for (const startEdge of graph.hubWalksByFromStopId.get(originStop.id) ?? []) {
    const hubStartStop = graph.stopsById.get(startEdge.to_stop_id);
    if (!hubStartStop || hubStartStop.id === destinationStop.id) continue;

    for (const { route, leg } of findDirectRouteMatches(
      hubStartStop.id,
      destinationStop.id,
      graph,
      excluded,
    )) {
      const walkLeg = createWalkLeg({
        fromStopId: originStop.id,
        fromName: originStop.name,
        toStopId: hubStartStop.id,
        toName: hubStartStop.name,
        fromLatLng: { lat: originStop.lat, lng: originStop.lng },
        toLatLng: { lat: hubStartStop.lat, lng: hubStartStop.lng },
        distanceKm: startEdge.distance_meters / 1000,
        durationMins: startEdge.walk_mins,
        instruction: startEdge.guidance,
        landmarkCue: hubStartStop.landmark,
      });

      const option = finalizeOption({
        id: `t1-hubstart-${originStop.id}-${hubStartStop.id}-${route.id}`,
        tier: 'transfer_1',
        title: `Walk to ${hubStartStop.name} -> ${route.code}`,
        legs: wrapWithAccessEgress([walkLeg, leg]),
        transferCount: 1,
        extraWaitMins: Math.ceil(route.headway_mins / 2),
        directCabFareInr,
      });

      considerCandidate(`hubstart::${hubStartStop.id}::${route.id}`, option);
    }
  }

  return Array.from(bestBySignature.values()).sort((a, b) =>
    compareWithinTier(a, b, filter),
  );
}

function buildSmartHybridOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  accessRawKm: number;
  egressRawKm: number;
  accessWalkLeg: JourneyLeg | null;
  egressWalkLeg: JourneyLeg | null;
  tier1And2Options: JourneyOption[];
  graph: TransitGraph;
  excluded: Set<string>;
  directCabFareInr: number;
  filter: RouteFilterMode;
}): JourneyOption[] {
  const {
    originStop,
    destinationStop,
    originPoint,
    destinationPoint,
    accessRawKm,
    egressRawKm,
    accessWalkLeg,
    egressWalkLeg,
    tier1And2Options,
    graph,
    excluded,
    directCabFareInr,
    filter,
  } = params;

  const hybrids: JourneyOption[] = [];

  // Trigger A: First/last-mile connector when nearest stop rawKm > 1.0
  if ((accessRawKm > 1.0 || egressRawKm > 1.0) && tier1And2Options.length > 0) {
    const baseOption = tier1And2Options[0];
    const coreLegs = baseOption.legs.filter(
      (leg) => leg !== accessWalkLeg && leg !== egressWalkLeg,
    );

    const newLegs: JourneyLeg[] = [];
    const reasons: string[] = [];

    if (accessRawKm > 1.0 && originPoint) {
      const roadKm = computeWalkDistanceKm(accessRawKm);
      newLegs.push(
        createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromName: 'Your Location',
          toStopId: originStop.id,
          toName: originStop.name,
          fromLatLng: originPoint,
          toLatLng: { lat: originStop.lat, lng: originStop.lng },
          distanceKm: roadKm,
          durationMins: Math.max(3, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a short Rapido Bike-Taxi (${roadKm.toFixed(1)} km) to ${originStop.name} to avoid a >1.0 km walk.`,
          landmarkCue: originStop.landmark,
        }),
      );
      reasons.push(
        `Origin stop ${originStop.name} is ${accessRawKm.toFixed(2)} km away (>1.0 km walk threshold)`,
      );
    } else if (accessWalkLeg) {
      newLegs.push(accessWalkLeg);
    }

    newLegs.push(...coreLegs);

    if (egressRawKm > 1.0 && destinationPoint) {
      const roadKm = computeWalkDistanceKm(egressRawKm);
      newLegs.push(
        createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromStopId: destinationStop.id,
          fromName: destinationStop.name,
          toName: 'Destination',
          fromLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
          toLatLng: destinationPoint,
          distanceKm: roadKm,
          durationMins: Math.max(3, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a short Rapido Bike-Taxi (${roadKm.toFixed(1)} km) from ${destinationStop.name} to your destination.`,
          landmarkCue: destinationStop.landmark,
        }),
      );
      reasons.push(
        `Destination stop ${destinationStop.name} is ${egressRawKm.toFixed(2)} km away (>1.0 km walk threshold)`,
      );
    } else if (egressWalkLeg) {
      newLegs.push(egressWalkLeg);
    }

    hybrids.push(
      finalizeOption({
        id: `hybrid-mile-${baseOption.id}`,
        tier: 'smart_hybrid',
        title: `Smart Hybrid: Connector + ${baseOption.title}`,
        legs: newLegs,
        transferCount: baseOption.transferCount,
        extraWaitMins: Math.max(
          0,
          baseOption.totalDurationMins -
            baseOption.legs.reduce((sum, l) => sum + l.durationMins, 0),
        ),
        directCabFareInr,
        connectorReason: `${reasons.join('; ')} — bridges directly onto public transit.`,
      }),
    );
  }

  // Trigger B: Replaces >= 2 messy transfers (0 Tier 1/2 routes found) via trunk connector
  if (tier1And2Options.length === 0) {
    const candidateHubs = [...graph.network.stops]
      .filter((s) => s.id !== originStop.id && s.id !== destinationStop.id)
      .map((s) => ({
        stop: s,
        rawKm: haversineDistanceKm(originStop, s),
      }))
      .filter((item) => item.rawKm <= 12)
      .sort((a, b) => a.rawKm - b.rawKm || a.stop.id.localeCompare(b.stop.id));

    for (const { stop: hubStop, rawKm } of candidateHubs) {
      const trunkMatches = findDirectRouteMatches(
        hubStop.id,
        destinationStop.id,
        graph,
        excluded,
      );
      if (trunkMatches.length === 0) continue;

      for (const { route, leg } of trunkMatches) {
        const startPoint = originPoint ?? { lat: originStop.lat, lng: originStop.lng };
        const effectiveRawKm = originPoint
          ? haversineDistanceKm(originPoint, hubStop)
          : rawKm;
        const roadKm = computeWalkDistanceKm(effectiveRawKm);

        const connectorLeg = createConnectorLeg({
          providerName: 'Rapido Bike-Taxi',
          fromStopId: originPoint ? undefined : originStop.id,
          fromName: originPoint ? 'Your Location' : originStop.name,
          toStopId: hubStop.id,
          toName: hubStop.name,
          fromLatLng: startPoint,
          toLatLng: { lat: hubStop.lat, lng: hubStop.lng },
          distanceKm: roadKm,
          durationMins: Math.max(4, Math.round(roadKm * 2.2)),
          fareInr: estimateRapidoBikeFareInr(roadKm),
          instruction: `Take a short Rapido Bike-Taxi (${roadKm.toFixed(1)} km) to ${hubStop.name} to catch ${route.code}.`,
          landmarkCue: hubStop.landmark,
        });

        const legs: JourneyLeg[] = [connectorLeg, leg];
        if (egressRawKm > 1.0 && destinationPoint) {
          const egressRoadKm = computeWalkDistanceKm(egressRawKm);
          legs.push(
            createConnectorLeg({
              providerName: 'Rapido Bike-Taxi',
              fromStopId: destinationStop.id,
              fromName: destinationStop.name,
              toName: 'Destination',
              fromLatLng: { lat: destinationStop.lat, lng: destinationStop.lng },
              toLatLng: destinationPoint,
              distanceKm: egressRoadKm,
              durationMins: Math.max(3, Math.round(egressRoadKm * 2.2)),
              fareInr: estimateRapidoBikeFareInr(egressRoadKm),
              instruction: `Take a short Rapido Bike-Taxi (${egressRoadKm.toFixed(1)} km) from ${destinationStop.name} to your destination.`,
              landmarkCue: destinationStop.landmark,
            }),
          );
        } else if (egressWalkLeg) {
          legs.push(egressWalkLeg);
        }

        hybrids.push(
          finalizeOption({
            id: `hybrid-trunk-${originStop.id}-${hubStop.id}-${route.id}`,
            tier: 'smart_hybrid',
            title: `Smart Hybrid: Connector to ${hubStop.name} + ${route.code}`,
            legs,
            transferCount: 1,
            extraWaitMins: Math.ceil(route.headway_mins / 2),
            directCabFareInr,
            connectorReason: `Avoids 2+ transfers or missed single-route corridor by connecting to ${hubStop.name} (${route.code}).`,
          }),
        );
      }

      if (hybrids.length >= 3) break;
    }
  }

  return hybrids.sort((a, b) => compareWithinTier(a, b, filter)).slice(0, 2);
}

function buildFallbackOptions(params: {
  originStop: Stop;
  destinationStop: Stop;
  originPoint?: LatLngPoint;
  destinationPoint?: LatLngPoint;
  roadDistanceKm: number;
  directCabFareInr: number;
}): JourneyOption[] {
  const {
    originStop,
    destinationStop,
    originPoint,
    destinationPoint,
    roadDistanceKm,
    directCabFareInr,
  } = params;

  const fromLatLng = originPoint ?? { lat: originStop.lat, lng: originStop.lng };
  const toLatLng = destinationPoint ?? {
    lat: destinationStop.lat,
    lng: destinationStop.lng,
  };
  const fromName = originPoint ? 'Your Location' : originStop.name;
  const toName = destinationPoint ? 'Destination' : destinationStop.name;

  const autoFare = estimateRtaAutoMeterFareInr(roadDistanceKm);
  const rapidoFare = estimateRapidoBikeFareInr(roadDistanceKm);
  const uberFare = directCabFareInr;

  const autoOption = finalizeOption({
    id: `fallback-rta-auto-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Bengaluru RTA Meter Auto (Fair-Fare Baseline)',
    legs: [
      createConnectorLeg({
        providerName: 'Bengaluru RTA Meter Auto',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(5, Math.round(roadDistanceKm * 3.0)),
        fareInr: autoFare,
        instruction: `Official Bengaluru RTA Meter Auto estimate (₹36 first 2 km + ₹18/km for ${roadDistanceKm.toFixed(1)} km). Insist on meter.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  const rapidoOption = finalizeOption({
    id: `fallback-rapido-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Rapido Bike-Taxi (Point-to-Point Estimate)',
    legs: [
      createConnectorLeg({
        providerName: 'Rapido Bike-Taxi',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(4, Math.round(roadDistanceKm * 2.2)),
        fareInr: rapidoFare,
        instruction: `Estimated Rapido Bike-Taxi fare for ${roadDistanceKm.toFixed(1)} km point-to-point ride.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  const uberOption = finalizeOption({
    id: `fallback-uber-${originStop.id}-${destinationStop.id}`,
    tier: 'fallback',
    title: 'Uber Go Cab (Point-to-Point Estimate)',
    legs: [
      createConnectorLeg({
        providerName: 'Uber Go',
        fromStopId: originStop.id,
        fromName,
        toStopId: destinationStop.id,
        toName,
        fromLatLng,
        toLatLng,
        distanceKm: roadDistanceKm,
        durationMins: Math.max(6, Math.round(roadDistanceKm * 3.2)),
        fareInr: uberFare,
        instruction: `Estimated Uber Go cab fare for ${roadDistanceKm.toFixed(1)} km point-to-point ride.`,
        landmarkCue: destinationStop.landmark,
      }),
    ],
    transferCount: 0,
    directCabFareInr,
  });

  return [autoOption, rapidoOption, uberOption];
}

/**
 * Plans tiered journeys adhering strictly to Public-Transport-First guardrails.
 */
export function planJourneys(params: PlanJourneysParams): JourneySearchResult {
  const originStop = resolveEndpointStop(
    params.originStopId,
    params.originPoint,
    params.graph,
  );
  const destinationStop = resolveEndpointStop(
    params.destinationStopId,
    params.destinationPoint,
    params.graph,
  );

  if (!originStop || !destinationStop || originStop.id === destinationStop.id) {
    return {
      originStop,
      destinationStop,
      primaryOptions: [],
      fallbackOptions: [],
    };
  }

  const excluded = new Set(params.excludeRouteIds ?? []);

  const rawCorridorKm =
    params.originPoint &&
    params.destinationPoint &&
    isValidLatLng(params.originPoint.lat, params.originPoint.lng) &&
    isValidLatLng(params.destinationPoint.lat, params.destinationPoint.lng)
      ? haversineDistanceKm(params.originPoint, params.destinationPoint)
      : haversineDistanceKm(
          { lat: originStop.lat, lng: originStop.lng },
          { lat: destinationStop.lat, lng: destinationStop.lng },
        );

  const roadDistanceKm = Math.max(
    0.5,
    Number(computeWalkDistanceKm(rawCorridorKm).toFixed(2)),
  );
  const directCabFareInr = estimateUberCabFareInr(roadDistanceKm);

  const { accessRawKm, egressRawKm, accessWalkLeg, egressWalkLeg } =
    buildWalkAccessEgressLegs({
      originPoint: params.originPoint,
      destinationPoint: params.destinationPoint,
      originStop,
      destinationStop,
    });

  // Tier 1: Direct BMTC / Namma Metro routes (forward and reverse)
  const directMatches = findDirectRouteMatches(
    originStop.id,
    destinationStop.id,
    params.graph,
    excluded,
  );

  const directOptions: JourneyOption[] = directMatches.map(({ route, leg }) => {
    const legs: JourneyLeg[] = [];
    if (accessWalkLeg) legs.push(accessWalkLeg);
    legs.push(leg);
    if (egressWalkLeg) legs.push(egressWalkLeg);

    return finalizeOption({
      id: `direct-${route.id}-${originStop.id}-${destinationStop.id}`,
      tier: 'direct',
      title: `Direct ${route.mode === 'metro' ? 'Metro' : 'BMTC'} ${route.code}`,
      legs,
      transferCount: 0,
      directCabFareInr,
    });
  });

  // Tier 2: 1-Transfer (shared stop OR across HUB_WALK_EDGES)
  const transferOptions = buildOneTransferOptions({
    originStop,
    destinationStop,
    graph: params.graph,
    excluded,
    accessWalkLeg,
    egressWalkLeg,
    directCabFareInr,
    filter: params.filter,
  });

  const tier1And2 = sortPrimaryOptions(
    [...directOptions, ...transferOptions],
    params.filter,
  );

  // Tier 3: Smart Hybrid (only when rawKm > 1.0 OR 0 Tier 1/2 options)
  const smartHybridOptions = buildSmartHybridOptions({
    originStop,
    destinationStop,
    originPoint: params.originPoint,
    destinationPoint: params.destinationPoint,
    accessRawKm,
    egressRawKm,
    accessWalkLeg,
    egressWalkLeg,
    tier1And2Options: tier1And2,
    graph: params.graph,
    excluded,
    directCabFareInr,
    filter: params.filter,
  });

  const primaryOptions = sortPrimaryOptions(
    [...tier1And2, ...smartHybridOptions],
    params.filter,
  );

  // Tier 4: Secondary Fair-Fare Fallback (always kept separate from primaryOptions)
  const fallbackOptions = buildFallbackOptions({
    originStop,
    destinationStop,
    originPoint: params.originPoint,
    destinationPoint: params.destinationPoint,
    roadDistanceKm,
    directCabFareInr,
  });

  return {
    originStop,
    destinationStop,
    primaryOptions,
    fallbackOptions,
  };
}

/**
 * Generates plain-English turn-by-turn Co-Pilot steps with landmark and alighting cues.
 */
export function buildCoPilotSteps(
  option: JourneyOption,
  graph: TransitGraph,
): CoPilotStep[] {
  const steps: CoPilotStep[] = [];

  option.legs.forEach((leg, legIndex) => {
    const fromStop = leg.fromStopId ? graph.stopsById.get(leg.fromStopId) : undefined;
    const toStop = leg.toStopId ? graph.stopsById.get(leg.toStopId) : undefined;

    if (leg.mode === 'walk') {
      const hubEdge =
        leg.fromStopId && leg.toStopId
          ? (graph.hubWalksByFromStopId.get(leg.fromStopId) ?? []).find(
              (edge) => edge.to_stop_id === leg.toStopId,
            )
          : undefined;
      const isTransferWalk =
        Boolean(hubEdge) ||
        (legIndex > 0 && legIndex < option.legs.length - 1);

      steps.push({
        id: `${option.id}-leg-${legIndex}-walk`,
        legIndex,
        stopId: leg.toStopId ?? leg.fromStopId,
        mode: 'walk',
        kind: isTransferWalk ? 'transfer' : 'walk',
        title: isTransferWalk
          ? `Transfer Walk: ${leg.fromName} to ${leg.toName}`
          : `Walk to ${leg.toName}`,
        instruction: hubEdge ? hubEdge.guidance : leg.instruction,
        landmark: toStop?.landmark ?? leg.landmarkCue,
        durationMins: leg.durationMins,
        colorHex: leg.colorHex,
      });
      return;
    }

    if (leg.mode === 'connector') {
      steps.push({
        id: `${option.id}-leg-${legIndex}-connector`,
        legIndex,
        stopId: leg.toStopId ?? leg.fromStopId,
        mode: 'connector',
        kind: 'connector',
        title: `${leg.providerName ?? 'Connector'}: ${leg.fromName} to ${leg.toName}`,
        instruction: leg.instruction,
        landmark: toStop?.landmark ?? fromStop?.landmark ?? leg.landmarkCue,
        durationMins: leg.durationMins,
        colorHex: leg.colorHex,
      });
      return;
    }

    // Transit leg (bus or metro)
    const totalStops = leg.intermediateStops.length + 1;
    const modeLabel = leg.mode === 'metro' ? 'Namma Metro' : 'BMTC';

    steps.push({
      id: `${option.id}-leg-${legIndex}-board`,
      legIndex,
      stopId: leg.fromStopId,
      mode: leg.mode,
      kind: 'board',
      title: `Board ${modeLabel} ${leg.routeCode ?? ''}`.trim(),
      instruction: `Board ${leg.routeCode ?? modeLabel} at ${leg.fromName} towards ${leg.toName}${leg.headwayMins ? ` (every ~${leg.headwayMins} mins)` : ''}.`,
      landmark: fromStop?.landmark ?? leg.landmarkCue,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    steps.push({
      id: `${option.id}-leg-${legIndex}-ride`,
      legIndex,
      stopId: leg.fromStopId,
      mode: leg.mode,
      kind: 'ride',
      title: `Ride ${totalStops} ${totalStops === 1 ? 'stop' : 'stops'} to ${leg.toName}`,
      instruction:
        leg.intermediateStops.length > 0
          ? `Stay onboard for ${totalStops} stops (~${leg.durationMins} mins), passing ${leg.intermediateStops.map((s) => s.name).join(', ')}.`
          : `Stay onboard for 1 stop (~${leg.durationMins} mins) directly to ${leg.toName}.`,
      durationMins: leg.durationMins,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    if (leg.intermediateStops.length >= 2) {
      const countdownStop =
        leg.intermediateStops[leg.intermediateStops.length - 2];
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: countdownStop.id,
        mode: leg.mode,
        kind: 'countdown',
        title: '2 stops before alighting',
        instruction: `2 stops before alighting: Watch for ${countdownStop.name} (${countdownStop.landmark}) and move near the exit for ${leg.toName}.`,
        landmark: countdownStop.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    } else if (leg.intermediateStops.length === 1) {
      const countdownStop = leg.intermediateStops[0];
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: countdownStop.id,
        mode: leg.mode,
        kind: 'countdown',
        title: '1 stop before alighting',
        instruction: `1 stop before alighting: After ${countdownStop.name} (${countdownStop.landmark}), get ready to exit at ${leg.toName}.`,
        landmark: countdownStop.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    } else {
      steps.push({
        id: `${option.id}-leg-${legIndex}-countdown`,
        legIndex,
        stopId: leg.toStopId,
        mode: leg.mode,
        kind: 'countdown',
        title: 'Next stop is your destination',
        instruction: `Next stop is ${leg.toName} — prepare to alight shortly after boarding.`,
        landmark: toStop?.landmark,
        routeCode: leg.routeCode,
        colorHex: leg.colorHex,
      });
    }

    steps.push({
      id: `${option.id}-leg-${legIndex}-alight`,
      legIndex,
      stopId: leg.toStopId,
      mode: leg.mode,
      kind: 'alight',
      title: `Alight at ${leg.toName}`,
      instruction: `Get off ${leg.routeCode ?? modeLabel} at ${leg.toName}. Look for: ${toStop?.landmark ?? leg.toName}.`,
      landmark: toStop?.landmark,
      routeCode: leg.routeCode,
      colorHex: leg.colorHex,
    });

    const nextLeg = option.legs[legIndex + 1];
    if (nextLeg && (nextLeg.mode === 'bus' || nextLeg.mode === 'metro')) {
      steps.push({
        id: `${option.id}-leg-${legIndex}-transfer-samehub`,
        legIndex,
        stopId: leg.toStopId,
        mode: leg.mode,
        kind: 'transfer',
        title: `Transfer at ${leg.toName} to ${nextLeg.routeCode ?? nextLeg.mode}`,
        instruction: `Same-hub transfer at ${leg.toName}: walk ~${SAME_HUB_TRANSFER_WALK_MINS} mins to the ${nextLeg.mode === 'metro' ? 'Metro platform' : 'adjacent bus bay'} for ${nextLeg.routeCode ?? nextLeg.mode}.`,
        landmark: toStop?.landmark,
        durationMins: SAME_HUB_TRANSFER_WALK_MINS,
        routeCode: nextLeg.routeCode,
        colorHex: leg.colorHex,
      });
    }
  });

  return steps;
}

/**
 * Re-plans alternatives from the commuter's current stop excluding a missed route.
 */
export function rerouteFromStop(
  params: RerouteFromStopParams,
): JourneySearchResult {
  return planJourneys({
    originStopId: params.currentStopId,
    destinationStopId: params.destinationStopId,
    filter: params.filter,
    graph: params.graph,
    excludeRouteIds: [params.missedRouteId],
  });
}
