import { describe, expect, it } from 'vitest';
import {
  CORRIDOR_PRESETS,
  CORRIDOR_ROUTE_STOPS,
  CORRIDOR_ROUTES,
  CORRIDOR_STOPS,
  HUB_WALK_EDGES,
} from '@/data/transitData';
import {
  computeWalkDistanceKm,
  computeWalkMinutes,
  estimateRapidoBikeFareInr,
  estimateRtaAutoMeterFareInr,
  estimateTransitFareInr,
  estimateUberCabFareInr,
  haversineDistanceKm,
  isOutsideCorridor,
  isValidLatLng,
} from '@/lib/geo';
import { buildCommuterAppLinks } from '@/lib/rideLinks';
import {
  buildCoPilotSteps,
  buildTransitGraph,
  findNearbyStops,
  formatMinutes12h,
  getUpcomingStopDepartures,
  parseTimeToMinutes,
  planJourneys,
  rerouteFromStop,
} from '@/lib/routingEngine';
import type { LatLngPoint, RouteFilterMode, TransitNetwork } from '@/types/transit';

const TEST_NETWORK: TransitNetwork = {
  stops: CORRIDOR_STOPS,
  routes: CORRIDOR_ROUTES,
  routeStops: CORRIDOR_ROUTE_STOPS,
  hubWalkEdges: HUB_WALK_EDGES,
  presets: CORRIDOR_PRESETS,
};

const GRAPH = buildTransitGraph(TEST_NETWORK);

function pointNorthOf(base: LatLngPoint, km: number): LatLngPoint {
  const latDelta = (km / 6371) * (180 / Math.PI);
  return { lat: base.lat + latDelta, lng: base.lng };
}

describe('geo.ts', () => {
  it('validates WGS84 coordinates and rejects NaN/out-of-range inputs', () => {
    expect(isValidLatLng(13.0324, 77.5992)).toBe(true);
    expect(isValidLatLng(-90, 180)).toBe(true);
    expect(isValidLatLng(91, 77.5)).toBe(false);
    expect(isValidLatLng(13.0, -181)).toBe(false);
    expect(isValidLatLng(Number.NaN, 77.5)).toBe(false);
    expect(isValidLatLng(13.0, Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('computes Haversine distance and 1.35x pedestrian walk detour math', () => {
    const svit = GRAPH.stopsById.get('svit-gate')!;
    const majestic = GRAPH.stopsById.get('majestic-bus')!;

    expect(haversineDistanceKm(svit, svit)).toBe(0);
    const rawKm = haversineDistanceKm(svit, majestic);
    expect(rawKm).toBeGreaterThan(20);
    expect(rawKm).toBeLessThan(23);

    expect(computeWalkDistanceKm(0)).toBe(0);
    expect(computeWalkDistanceKm(1.0)).toBeCloseTo(1.35, 6);
    expect(computeWalkMinutes(0)).toBe(0);
    // 1.0 km * 1.35 = 1350 m / 75 m/min = 18 mins
    expect(computeWalkMinutes(1.0)).toBe(18);
    // Tiny positive walk rounds up to at least 1 min
    expect(computeWalkMinutes(0.01)).toBe(1);
  });

  it('enforces the 5.0 km corridor boundary (5.0 inside vs 5.1 outside)', () => {
    const singleStop = [GRAPH.stopsById.get('hebbal')!];
    const hebbal = singleStop[0];

    const atExact5Km = pointNorthOf(hebbal, 4.9999);
    const at5Point1Km = pointNorthOf(hebbal, 5.1);

    const insideCheck = isOutsideCorridor(
      atExact5Km.lat,
      atExact5Km.lng,
      singleStop,
      5.0,
    );
    expect(insideCheck.outside).toBe(false);
    expect(insideCheck.nearestStop?.id).toBe('hebbal');
    expect(insideCheck.nearestKm).toBeLessThanOrEqual(5.0);

    const outsideCheck = isOutsideCorridor(
      at5Point1Km.lat,
      at5Point1Km.lng,
      singleStop,
      5.0,
    );
    expect(outsideCheck.outside).toBe(true);
    expect(outsideCheck.nearestStop?.id).toBe('hebbal');
    expect(outsideCheck.nearestKm).toBeGreaterThan(5.0);
  });

  it('estimates Bengaluru RTA meter auto, Rapido, Uber, and BMTC/Metro fares as integers', () => {
    // RTA meter auto: ₹36 base <= 2 km + ₹18/km thereafter
    expect(estimateRtaAutoMeterFareInr(0.8)).toBe(36);
    expect(estimateRtaAutoMeterFareInr(2.0)).toBe(36);
    expect(estimateRtaAutoMeterFareInr(5.0)).toBe(90);
    expect(estimateRtaAutoMeterFareInr(10.0)).toBe(180);

    // Rapido & Uber
    expect(estimateRapidoBikeFareInr(5)).toBe(75);
    expect(estimateUberCabFareInr(5)).toBe(170);

    // Official 2025/2026 BMTC & Namma Metro slabs
    expect(estimateTransitFareInr('ordinary', 1.5)).toBe(10);
    expect(estimateTransitFareInr('ordinary', 28.1)).toBe(45);
    expect(estimateTransitFareInr('vajra_ac', 1)).toBe(20);
    expect(estimateTransitFareInr('vajra_ac', 30)).toBe(90);
    expect(estimateTransitFareInr('vayu_vajra', 2)).toBe(60);
    expect(estimateTransitFareInr('vayu_vajra', 30)).toBe(350);
    expect(estimateTransitFareInr('vayu_vajra', 42)).toBe(425);
    expect(estimateTransitFareInr('metro_green', 1.8)).toBe(11);
    expect(estimateTransitFareInr('metro_purple', 7.8)).toBe(42);
    expect(estimateTransitFareInr('metro_purple', 12.6)).toBe(63);
    expect(estimateTransitFareInr('metro_purple', 28)).toBe(95);
  });
});

describe('routingEngine.ts', () => {
  it('returns empty results when originStopId === destinationStopId', () => {
    const res = planJourneys({
      originStopId: 'hebbal',
      destinationStopId: 'hebbal',
      filter: 'balanced',
      graph: GRAPH,
    });
    expect(res.originStop?.id).toBe('hebbal');
    expect(res.destinationStop?.id).toBe('hebbal');
    expect(res.primaryOptions).toEqual([]);
    expect(res.fallbackOptions).toEqual([]);
  });

  it('supports bidirectional direct routes (svit-gate -> majestic-bus AND majestic-bus -> svit-gate)', () => {
    const forward = planJourneys({
      originStopId: 'svit-gate',
      destinationStopId: 'majestic-bus',
      filter: 'balanced',
      graph: GRAPH,
    });

    const fwdDirect = forward.primaryOptions.find(
      (o) => o.tier === 'direct' && o.legs[0]?.routeId === 'bmtc-285m',
    );
    expect(fwdDirect).toBeDefined();
    expect(fwdDirect!.transferCount).toBe(0);
    expect(fwdDirect!.totalDurationMins).toBe(64);
    expect(fwdDirect!.totalFareInr).toBe(45);
    expect(fwdDirect!.legs[0].intermediateStops[0].id).toBe('yelahanka-new-town');
    expect(
      fwdDirect!.legs[0].intermediateStops[
        fwdDirect!.legs[0].intermediateStops.length - 1
      ].id,
    ).toBe('mekhri-circle');

    const reverse = planJourneys({
      originStopId: 'majestic-bus',
      destinationStopId: 'svit-gate',
      filter: 'balanced',
      graph: GRAPH,
    });

    const revDirect = reverse.primaryOptions.find(
      (o) => o.tier === 'direct' && o.legs[0]?.routeId === 'bmtc-285m',
    );
    expect(revDirect).toBeDefined();
    expect(revDirect!.transferCount).toBe(0);
    expect(revDirect!.totalDurationMins).toBe(64);
    expect(revDirect!.totalFareInr).toBe(45);
    expect(revDirect!.legs[0].intermediateStops[0].id).toBe('mekhri-circle');
    expect(
      revDirect!.legs[0].intermediateStops[
        revDirect!.legs[0].intermediateStops.length - 1
      ].id,
    ).toBe('yelahanka-new-town');
  });

  it('plans 1-transfer routes including shared stations and HUB_WALK_EDGES', () => {
    // Metro Green -> Metro Purple at Majestic Metro
    const yprToIndiranagar = planJourneys({
      originStopId: 'yeshwantpur-metro',
      destinationStopId: 'indiranagar-metro',
      filter: 'balanced',
      graph: GRAPH,
    });

    expect(yprToIndiranagar.primaryOptions.some((o) => o.tier === 'transfer_1')).toBe(
      true,
    );
    const metroInterchange = yprToIndiranagar.primaryOptions.find(
      (o) =>
        o.legs.some((l) => l.routeId === 'metro-green') &&
        o.legs.some((l) => l.routeId === 'metro-purple'),
    );
    expect(metroInterchange).toBeDefined();
    expect(metroInterchange!.transferCount).toBe(1);
    // Unpaid-area Green+Purple interchange uses combined distance (6.4 + 7.8 = 14.2 km -> ₹63)
    expect(metroInterchange!.totalFareInr).toBe(63);

    // Bus 285-M + Hub Walk (majestic-bus -> majestic-metro) + Purple Line
    const svitToMgRoad = planJourneys({
      originStopId: 'svit-gate',
      destinationStopId: 'mg-road-metro',
      filter: 'balanced',
      graph: GRAPH,
    });

    const hubWalkOption = svitToMgRoad.primaryOptions.find(
      (o) =>
        o.tier === 'transfer_1' &&
        o.legs.some((l) => l.routeId === 'bmtc-285m') &&
        o.legs.some((l) => l.routeId === 'metro-purple') &&
        lWalkBetween(o, 'majestic-bus', 'majestic-metro'),
    );
    expect(hubWalkOption).toBeDefined();
    const walkLeg = hubWalkOption!.legs.find(
      (l) => l.mode === 'walk' && l.fromStopId === 'majestic-bus',
    )!;
    expect(walkLeg.durationMins).toBe(6);
    expect(walkLeg.instruction).toBe(HUB_WALK_EDGES[0].guidance);

    // Yeshwantpur Metro -> Tin Factory via Green + Purple + KR Puram hub walk
    const yprToTinFactory = planJourneys({
      originStopId: 'yeshwantpur-metro',
      destinationStopId: 'tin-factory',
      filter: 'balanced',
      graph: GRAPH,
    });
    const metroPlusWalk = yprToTinFactory.primaryOptions.find(
      (o) =>
        o.legs.some((l) => l.routeId === 'metro-green') &&
        o.legs.some((l) => l.routeId === 'metro-purple') &&
        o.legs.some(
          (l) =>
            l.mode === 'walk' &&
            l.fromStopId === 'kr-puram-metro' &&
            l.toStopId === 'tin-factory',
        ),
    );
    expect(metroPlusWalk).toBeDefined();
  });

  it('respects the 1.0 km Smart Hybrid boundary (1.0 walkable vs > 1.0 connector)', () => {
    const hebbal = GRAPH.stopsById.get('hebbal')!;
    const mgRoad = GRAPH.stopsById.get('mg-road-metro')!;

    // Use 0.9999 km (~1.0 km walkable) vs 1.25 km (> 1.0 km connector)
    const walkableOrigin = pointNorthOf(hebbal, 0.9999);
    const farOrigin = pointNorthOf(hebbal, 1.25);

    const nearbyWalkable = findNearbyStops(walkableOrigin, TEST_NETWORK, 1);
    expect(nearbyWalkable[0].stop.id).toBe('hebbal');
    expect(nearbyWalkable[0].requiresConnector).toBe(false);

    const nearbyFar = findNearbyStops(farOrigin, TEST_NETWORK, 1);
    expect(nearbyFar[0].stop.id).toBe('hebbal');
    expect(nearbyFar[0].requiresConnector).toBe(true);

    const walkableSearch = planJourneys({
      originStopId: hebbal.id,
      destinationStopId: mgRoad.id,
      originPoint: walkableOrigin,
      filter: 'balanced',
      graph: GRAPH,
    });
    expect(
      walkableSearch.primaryOptions.some((o) => o.tier === 'smart_hybrid'),
    ).toBe(false);

    const connectorSearch = planJourneys({
      originStopId: hebbal.id,
      destinationStopId: mgRoad.id,
      originPoint: farOrigin,
      filter: 'balanced',
      graph: GRAPH,
    });
    const hybrid = connectorSearch.primaryOptions.find(
      (o) => o.tier === 'smart_hybrid',
    );
    expect(hybrid).toBeDefined();
    expect(hybrid!.legs.some((l) => l.mode === 'connector')).toBe(true);
    expect(hybrid!.connectorReason).toContain('>1.0 km');
  });

  it('always ranks Tier 1/2 above Tier 3/4 across all 3 filters', () => {
    const hebbal = GRAPH.stopsById.get('hebbal')!;
    const farOrigin = pointNorthOf(hebbal, 1.8);
    const filters: RouteFilterMode[] = [
      'cheapest',
      'balanced',
      'fewest_transfers',
    ];

    for (const filter of filters) {
      const res = planJourneys({
        originStopId: 'hebbal',
        destinationStopId: 'mg-road-metro',
        originPoint: farOrigin,
        filter,
        graph: GRAPH,
      });

      expect(res.primaryOptions.some((o) => o.tier === 'fallback')).toBe(false);
      expect(res.fallbackOptions).toHaveLength(3);
      expect(res.fallbackOptions.every((o) => o.tier === 'fallback')).toBe(true);

      const tiers = res.primaryOptions.map((o) => o.tier);
      const firstTransferIdx = tiers.indexOf('transfer_1');
      const firstHybridIdx = tiers.indexOf('smart_hybrid');
      const lastDirectIdx = tiers.lastIndexOf('direct');

      expect(lastDirectIdx).toBeGreaterThanOrEqual(0);
      expect(firstHybridIdx).toBeGreaterThan(lastDirectIdx);
      if (firstTransferIdx !== -1) {
        expect(firstTransferIdx).toBeGreaterThan(lastDirectIdx);
        expect(firstHybridIdx).toBeGreaterThan(firstTransferIdx);
      }
    }
  });

  it('builds plain-English Co-Pilot steps with 2-stop countdown and hub guidance', () => {
    const res = planJourneys({
      originStopId: 'svit-gate',
      destinationStopId: 'mg-road-metro',
      filter: 'balanced',
      graph: GRAPH,
    });

    const hubOption = res.primaryOptions.find(
      (o) =>
        o.tier === 'transfer_1' &&
        o.legs.some((l) => l.routeId === 'bmtc-285m') &&
        o.legs.some((l) => l.routeId === 'metro-purple'),
    )!;

    const steps = buildCoPilotSteps(hubOption, GRAPH);
    expect(steps.some((s) => s.kind === 'board' && s.routeCode === '285-M')).toBe(
      true,
    );
    expect(steps.some((s) => s.kind === 'ride' && s.routeCode === '285-M')).toBe(
      true,
    );

    const countdown = steps.find(
      (s) => s.kind === 'countdown' && s.routeCode === '285-M',
    );
    expect(countdown).toBeDefined();
    expect(countdown!.title.toLowerCase()).toContain('2 stops before alighting');
    // 2 stops before majestic-bus on 285-M (hebbal -> mekhri-circle -> majestic-bus) is hebbal
    expect(countdown!.stopId).toBe('hebbal');
    expect(countdown!.landmark).toBeTruthy();

    const transferStep = steps.find((s) => s.kind === 'transfer');
    expect(transferStep).toBeDefined();
    expect(transferStep!.instruction).toBe(HUB_WALK_EDGES[0].guidance);

    const finalAlight = steps[steps.length - 1];
    expect(finalAlight.kind).toBe('alight');
    expect(finalAlight.stopId).toBe('mg-road-metro');
    expect(finalAlight.landmark).toContain('MG Road Metro');
  });

  it('excludes the missed route when rerouting via rerouteFromStop', () => {
    const rerouted = rerouteFromStop({
      currentStopId: 'hebbal',
      destinationStopId: 'majestic-bus',
      missedRouteId: 'bmtc-285m',
      filter: 'cheapest',
      graph: GRAPH,
    });

    expect(rerouted.primaryOptions.length).toBeGreaterThan(0);
    for (const option of rerouted.primaryOptions) {
      expect(option.legs.some((l) => l.routeId === 'bmtc-285m')).toBe(false);
    }
    expect(
      rerouted.primaryOptions.some((o) =>
        o.legs.some((l) => l.routeId === 'bmtc-284'),
      ),
    ).toBe(true);

    // Missing the only bus at svit-gate triggers Smart Hybrid connector to nearby hub
    const svitMissed = rerouteFromStop({
      currentStopId: 'svit-gate',
      destinationStopId: 'majestic-bus',
      missedRouteId: 'bmtc-285m',
      filter: 'balanced',
      graph: GRAPH,
    });
    expect(svitMissed.primaryOptions.length).toBeGreaterThan(0);
    expect(svitMissed.primaryOptions[0].tier).toBe('smart_hybrid');
    expect(svitMissed.primaryOptions[0].legs[0].mode).toBe('connector');
  });

  it('computes time-based GTFS departure schedules, after-hours service status, and commuter app redirects', () => {
    expect(parseTimeToMinutes('08:15')).toBe(495);
    expect(parseTimeToMinutes('25:00')).toBeUndefined();
    expect(formatMinutes12h(495)).toBe('8:15 AM');
    expect(formatMinutes12h(1162)).toBe('7:22 PM');

    // Daytime 08:15 AM (495 mins) should be operating with concrete departure & arrival labels
    const daytime = planJourneys({
      originStopId: 'svit-gate',
      destinationStopId: 'majestic-bus',
      filter: 'balanced',
      graph: GRAPH,
      departureMins: 495,
    });
    expect(daytime.primaryOptions.length).toBeGreaterThan(0);
    const dayOpt = daytime.primaryOptions[0];
    expect(dayOpt.serviceStatus).toBe('operating');
    expect(dayOpt.departAtLabel).toBeTruthy();
    expect(dayOpt.arriveAtLabel).toBeTruthy();
    expect(dayOpt.legs[0].nextDepartures?.length).toBeGreaterThan(0);

    // Late night 01:30 AM (90 mins) should mark transit routes as after_hours while cabs remain operating
    const afterHours = planJourneys({
      originStopId: 'svit-gate',
      destinationStopId: 'majestic-bus',
      filter: 'balanced',
      graph: GRAPH,
      departureMins: 90,
    });
    expect(afterHours.primaryOptions[0].serviceStatus).toBe('after_hours');
    expect(afterHours.fallbackOptions[0].serviceStatus).toBe('operating');

    // Upcoming stop departures lookup at Hebbal
    const hebbalDeps = getUpcomingStopDepartures('hebbal', 495, GRAPH, 6);
    expect(hebbalDeps.length).toBeGreaterThan(0);
    expect(hebbalDeps[0].nextDepartures.length).toBeGreaterThan(0);

    // Commuter deep-link generator includes Uber, Ola, Live Ride & Transit, Namma Yatri, Rapido
    const hebbal = GRAPH.stopsById.get('hebbal')!;
    const majestic = GRAPH.stopsById.get('majestic-bus')!;
    const links = buildCommuterAppLinks({
      from: { lat: hebbal.lat, lng: hebbal.lng },
      to: { lat: majestic.lat, lng: majestic.lng },
      fromLabel: hebbal.name,
      toLabel: majestic.name,
    });
    expect(links.map((l) => l.id)).toEqual([
      'uber',
      'ola',
      'google_directions',
      'namma_yatri',
      'rapido',
    ]);
    expect(links.find((l) => l.id === 'uber')?.href).toContain('m.uber.com');
    expect(links.find((l) => l.id === 'ola')?.href).toContain('book.olacabs.com');
    expect(links.find((l) => l.id === 'google_directions')?.href).toContain('google.com/maps/dir');
  });
});

function lWalkBetween(
  option: ReturnType<typeof planJourneys>['primaryOptions'][number],
  fromId: string,
  toId: string,
): boolean {
  return option.legs.some(
    (l) => l.mode === 'walk' && l.fromStopId === fromId && l.toStopId === toId,
  );
}
