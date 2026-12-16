import {
  computeWalkDistanceKm,
  estimateTransitFareInr,
  estimateUberCabFareInr,
  haversineDistanceKm,
} from '@/lib/geo';
import { formatMinutes12h } from '@/lib/routingEngine';
import type {
  JourneyLeg,
  JourneyOption,
  JourneyTier,
  LatLngPoint,
  RouteFilterMode,
  RouteServiceTier,
  Stop,
} from '@/types/transit';

interface GoogleLatLng {
  latitude?: number;
  longitude?: number;
}

interface GoogleTransitStep {
  travelMode?: string;
  distanceMeters?: number;
  staticDuration?: string;
  polyline?: { encodedPolyline?: string };
  startLocation?: { latLng?: GoogleLatLng };
  endLocation?: { latLng?: GoogleLatLng };
  navigationInstruction?: { instructions?: string };
  transitDetails?: {
    stopDetails?: {
      departureStop?: {
        name?: string;
        location?: { latLng?: GoogleLatLng };
      };
      arrivalStop?: {
        name?: string;
        location?: { latLng?: GoogleLatLng };
      };
      departureTime?: string;
      arrivalTime?: string;
    };
    headsign?: string;
    headway?: string;
    stopCount?: number;
    transitLine?: {
      name?: string;
      nameShort?: string;
      color?: string;
      vehicle?: {
        type?: string;
        name?: { text?: string };
      };
    };
  };
}

interface GoogleRoute {
  duration?: string;
  distanceMeters?: number;
  legs?: Array<{
    duration?: string;
    distanceMeters?: number;
    steps?: GoogleTransitStep[];
  }>;
}

interface GoogleRoutesResponse {
  routes?: GoogleRoute[];
}

export interface FetchGoogleTransitParams {
  origin: LatLngPoint;
  destination: LatLngPoint;
  originName?: string;
  destinationName?: string;
  preference: RouteFilterMode;
  departureMins?: number;
  explicitTimeRequested?: boolean;
  excludeRouteCodes?: string[];
  originStop?: Stop | null;
  destinationStop?: Stop | null;
  apiKey?: string;
}

/**
 * Decodes Google's encoded polyline algorithm (precision 1e-5) into [lat, lng] pairs.
 */
export function decodeGooglePolyline(encoded: string): [number, number][] {
  if (!encoded) return [];
  const coordinates: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      if (index >= encoded.length) break;
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    coordinates.push([lat / 1e5, lng / 1e5]);
  }

  return coordinates;
}

function parseDurationSecs(raw?: string): number {
  if (!raw) return 0;
  const match = /^(\d+(?:\.\d+)?)s$/i.exec(raw.trim());
  if (!match) return 0;
  return Math.round(Number(match[1]));
}

function formatIsoToIst12h(iso?: string): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10) % 24;
    const m = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10) % 60;
    return formatMinutes12h(h * 60 + m);
  } catch {
    return undefined;
  }
}

export function buildBengaluruDepartureIso(
  departureMins: number,
  now: Date = new Date(),
): string {
  const norm = ((Math.round(departureMins) % 1440) + 1440) % 1440;
  const hours = Math.floor(norm / 60)
    .toString()
    .padStart(2, '0');
  const mins = (norm % 60).toString().padStart(2, '0');

  let datePart: string;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const mo = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    datePart = `${y}-${mo}-${d}`;
  } catch {
    datePart = now.toISOString().slice(0, 10);
  }

  return new Date(`${datePart}T${hours}:${mins}:00+05:30`).toISOString();
}

function classifyGoogleTransitLine(
  lineName: string,
  shortName: string,
  vehicleType?: string,
  rawColor?: string,
): { mode: 'bus' | 'metro'; tier: RouteServiceTier; colorHex: string; code: string } {
  const upperType = (vehicleType ?? '').toUpperCase();
  const isMetro =
    upperType === 'SUBWAY' ||
    upperType === 'METRO_RAIL' ||
    upperType === 'HEAVY_RAIL' ||
    upperType === 'RAIL' ||
    upperType === 'TRAM';

  if (isMetro) {
    const lower = `${lineName} ${shortName}`.toLowerCase();
    if (lower.includes('purple')) {
      return { mode: 'metro', tier: 'metro_purple', colorHex: '#7C3AED', code: 'PURPLE-LINE' };
    }
    if (lower.includes('yellow')) {
      return { mode: 'metro', tier: 'metro_yellow', colorHex: '#CA8A04', code: 'YELLOW-LINE' };
    }
    if (lower.includes('pink')) {
      return { mode: 'metro', tier: 'metro_pink', colorHex: '#DB2777', code: 'PINK-LINE' };
    }
    return { mode: 'metro', tier: 'metro_green', colorHex: '#16A34A', code: 'GREEN-LINE' };
  }

  const code = (shortName || lineName || 'BMTC').trim();
  const upperCode = code.toUpperCase();
  const lowerName = lineName.toLowerCase();

  let tier: RouteServiceTier = 'ordinary';
  if (upperCode.startsWith('KIA') || lowerName.includes('vayu vajra')) {
    tier = 'vayu_vajra';
  } else if (upperCode.startsWith('V-') || lowerName.includes('vajra')) {
    tier = 'vajra_ac';
  }

  return {
    mode: 'bus',
    tier,
    colorHex: rawColor || '#2563EB',
    code,
  };
}

function toLatLng(loc?: GoogleLatLng, fallback?: LatLngPoint): LatLngPoint {
  if (
    loc &&
    typeof loc.latitude === 'number' &&
    typeof loc.longitude === 'number' &&
    Number.isFinite(loc.latitude) &&
    Number.isFinite(loc.longitude)
  ) {
    return { lat: loc.latitude, lng: loc.longitude };
  }
  return fallback ?? { lat: 12.9716, lng: 77.5946 };
}

function formatModeLabel(leg: JourneyLeg): string {
  if (leg.mode === 'bus') return leg.routeCode ?? 'BMTC';
  if (leg.mode === 'metro') {
    if (leg.serviceTier === 'metro_purple') return 'Purple Line';
    if (leg.serviceTier === 'metro_yellow') return 'Yellow Line';
    if (leg.serviceTier === 'metro_pink') return 'Pink Line';
    return 'Green Line';
  }
  if (leg.mode === 'walk') return `Walk ${leg.durationMins}m`;
  return leg.providerName ?? 'Ride';
}

/**
 * Queries official Google Maps Routes API v2 (`TRANSIT` mode) when `GOOGLE_MAPS_API_KEY` is configured.
 * Returns empty array if no API key is configured or on API error so the caller can fall back seamlessly.
 */
export async function fetchGoogleTransitOptions(
  params: FetchGoogleTransitParams,
): Promise<{ options: JourneyOption[]; usedGoogle: boolean }> {
  const apiKey = params.apiKey ?? process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return { options: [], usedGoogle: false };
  }

  const departureIso =
    params.explicitTimeRequested && typeof params.departureMins === 'number'
      ? buildBengaluruDepartureIso(params.departureMins)
      : undefined;

  const refEpochMs = departureIso ? new Date(departureIso).getTime() : Date.now();

  const requestBody: Record<string, unknown> = {
    origin: {
      location: {
        latLng: {
          latitude: params.origin.lat,
          longitude: params.origin.lng,
        },
      },
    },
    destination: {
      location: {
        latLng: {
          latitude: params.destination.lat,
          longitude: params.destination.lng,
        },
      },
    },
    travelMode: 'TRANSIT',
    computeAlternativeRoutes: true,
    transitPreferences: {
      allowedTravelModes: ['BUS', 'SUBWAY', 'TRAIN', 'LIGHT_RAIL'],
      ...(params.preference === 'fewest_transfers'
        ? { routingPreference: 'FEWER_TRANSFERS' }
        : {}),
    },
    ...(departureIso ? { departureTime: departureIso } : {}),
  };

  let response: Response;
  try {
    response = await fetch(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': [
            'routes.duration',
            'routes.distanceMeters',
            'routes.legs.duration',
            'routes.legs.distanceMeters',
            'routes.legs.steps.travelMode',
            'routes.legs.steps.distanceMeters',
            'routes.legs.steps.staticDuration',
            'routes.legs.steps.polyline.encodedPolyline',
            'routes.legs.steps.startLocation',
            'routes.legs.steps.endLocation',
            'routes.legs.steps.navigationInstruction',
            'routes.legs.steps.transitDetails',
          ].join(','),
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    return { options: [], usedGoogle: false };
  }

  if (!response.ok) {
    return { options: [], usedGoogle: false };
  }

  let data: GoogleRoutesResponse;
  try {
    data = (await response.json()) as GoogleRoutesResponse;
  } catch {
    return { options: [], usedGoogle: false };
  }

  const rawRoutes = Array.isArray(data.routes) ? data.routes : [];
  if (rawRoutes.length === 0) {
    return { options: [], usedGoogle: false };
  }

  const rawKm = haversineDistanceKm(params.origin, params.destination);
  const directCabFareInr = estimateUberCabFareInr(
    Math.max(1, computeWalkDistanceKm(rawKm)),
  );
  const excludedCodes = new Set(
    (params.excludeRouteCodes ?? []).map((c) => c.toUpperCase()),
  );

  const options: JourneyOption[] = [];

  rawRoutes.forEach((route, routeIdx) => {
    const steps = (route.legs ?? []).flatMap((l) => l.steps ?? []);
    if (steps.length === 0) return;

    const legs: JourneyLeg[] = [];
    let pendingWalk: JourneyLeg | null = null;

    const flushWalk = (nextName?: string) => {
      if (!pendingWalk) return;
      if (nextName) {
        pendingWalk.toName = nextName;
        pendingWalk.instruction = `Walk ~${pendingWalk.durationMins} mins (${pendingWalk.distanceKm.toFixed(2)} km) to ${nextName}.`;
      }
      legs.push(pendingWalk);
      pendingWalk = null;
    };

    for (const step of steps) {
      const mode = (step.travelMode ?? '').toUpperCase();
      const distKm = Math.max(
        0.05,
        Number(((step.distanceMeters ?? 100) / 1000).toFixed(2)),
      );
      const durMins = Math.max(1, Math.round(parseDurationSecs(step.staticDuration) / 60));
      const encoded = step.polyline?.encodedPolyline ?? '';
      const pathCoords = encoded ? decodeGooglePolyline(encoded) : undefined;
      const startPt = toLatLng(step.startLocation?.latLng, params.origin);
      const endPt = toLatLng(step.endLocation?.latLng, params.destination);

      if (mode === 'WALK') {
        if ((step.distanceMeters ?? 0) < 35 && steps.length > 1) {
          continue;
        }
        if (pendingWalk) {
          pendingWalk.durationMins += durMins;
          pendingWalk.distanceKm = Number((pendingWalk.distanceKm + distKm).toFixed(2));
          pendingWalk.toLatLng = endPt;
          if (pathCoords && pathCoords.length > 0) {
            pendingWalk.pathCoords = [
              ...(pendingWalk.pathCoords ?? []),
              ...pathCoords,
            ];
          }
        } else {
          const prevLeg = legs[legs.length - 1];
          const fromLabel =
            prevLeg?.toName ??
            params.originName ??
            params.originStop?.name ??
            'Your Location';
          const destLabel =
            params.destinationName ?? params.destinationStop?.name ?? 'Destination';
          pendingWalk = {
            mode: 'walk',
            colorHex: '#64748B',
            fromName: fromLabel,
            toName: destLabel,
            fromLatLng: startPt,
            toLatLng: endPt,
            intermediateStops: [],
            durationMins: durMins,
            distanceKm: distKm,
            fareInr: 0,
            instruction:
              step.navigationInstruction?.instructions ||
              `Walk ~${durMins} mins (${distKm.toFixed(2)} km) towards ${destLabel}.`,
            pathCoords: pathCoords && pathCoords.length >= 2 ? pathCoords : undefined,
          };
        }
        continue;
      }

      if (mode === 'TRANSIT' && step.transitDetails) {
        const td = step.transitDetails;
        const depStopName = td.stopDetails?.departureStop?.name ?? 'Boarding Stop';
        const arrStopName = td.stopDetails?.arrivalStop?.name ?? 'Alighting Stop';
        const depLatLng = toLatLng(td.stopDetails?.departureStop?.location?.latLng, startPt);
        const arrLatLng = toLatLng(td.stopDetails?.arrivalStop?.location?.latLng, endPt);
        const lineName = td.transitLine?.name ?? '';
        const shortName = td.transitLine?.nameShort ?? '';
        const classified = classifyGoogleTransitLine(
          lineName,
          shortName,
          td.transitLine?.vehicle?.type,
          td.transitLine?.color,
        );

        flushWalk(depStopName);

        const fareInr = estimateTransitFareInr(classified.tier, distKm);
        const depIso = td.stopDetails?.departureTime;
        const arrIso = td.stopDetails?.arrivalTime;
        const depMs = depIso ? new Date(depIso).getTime() : NaN;
        const waitMins = Number.isFinite(depMs)
          ? Math.max(0, Math.round((depMs - refEpochMs) / 60000))
          : undefined;
        const headwaySecs = parseDurationSecs(td.headway);
        const headwayMins = headwaySecs > 0 ? Math.max(2, Math.round(headwaySecs / 60)) : undefined;
        const stopCount = td.stopCount && td.stopCount > 0 ? td.stopCount : 1;

        legs.push({
          mode: classified.mode,
          routeId: `google-${classified.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          routeCode: classified.code,
          routeName: lineName || classified.code,
          serviceTier: classified.tier,
          colorHex: classified.colorHex,
          fromName: depStopName,
          toName: arrStopName,
          fromLatLng: depLatLng,
          toLatLng: arrLatLng,
          intermediateStops: [],
          stopCount,
          durationMins: durMins,
          distanceKm: distKm,
          fareInr,
          instruction: `Board ${classified.mode === 'metro' ? 'Namma Metro' : 'BMTC'} ${classified.code} at ${depStopName} towards ${td.headsign || arrStopName} (${stopCount} ${stopCount === 1 ? 'stop' : 'stops'}, ~${durMins} mins).`,
          headwayMins,
          departAtLabel: formatIsoToIst12h(depIso),
          arriveAtLabel: formatIsoToIst12h(arrIso),
          waitMins,
          serviceStatus: 'operating',
          pathCoords: pathCoords && pathCoords.length >= 2 ? pathCoords : undefined,
        });
      }
    }

    flushWalk(params.destinationName ?? params.destinationStop?.name ?? 'Destination');

    const transitLegs = legs.filter((l) => l.mode === 'bus' || l.mode === 'metro');
    if (transitLegs.length === 0) return;

    if (
      excludedCodes.size > 0 &&
      transitLegs.some((l) => l.routeCode && excludedCodes.has(l.routeCode.toUpperCase()))
    ) {
      return;
    }

    const transferCount = Math.max(0, transitLegs.length - 1);
    const tier: JourneyTier =
      transferCount === 0
        ? 'direct'
        : transferCount === 1
          ? 'transfer_1'
          : 'transfer_2';
    const totalFareInr = legs.reduce((sum, l) => sum + l.fareInr, 0);
    const totalDurationMins = Math.max(
      1,
      Math.round(parseDurationSecs(route.duration) / 60) ||
        legs.reduce((sum, l) => sum + l.durationMins, 0),
    );
    const firstTransit = transitLegs[0];
    const title =
      transferCount === 0
        ? `Direct ${firstTransit.mode === 'metro' ? 'Namma Metro' : 'BMTC'} ${firstTransit.routeCode}`
        : transitLegs.map((l) => l.routeCode ?? l.mode).join(' + ');

    options.push({
      id: `google-route-${routeIdx}-${transitLegs.map((l) => l.routeCode).join('-')}`,
      tier,
      title,
      legs,
      totalFareInr,
      totalDurationMins,
      transferCount,
      modeChain: legs.map(formatModeLabel),
      savingsVsCabInr: Math.max(0, directCabFareInr - totalFareInr),
      directCabFareInr,
      departAtLabel: firstTransit.departAtLabel ?? legs[0]?.departAtLabel,
      arriveAtLabel: legs[legs.length - 1]?.arriveAtLabel,
      nextDepartureInMins: firstTransit.waitMins ?? 0,
      serviceStatus: 'operating',
    });
  });

  // Sort according to user filter preference while keeping tier clarity
  options.sort((a, b) => {
    if (params.preference === 'cheapest') {
      return a.totalFareInr - b.totalFareInr || a.totalDurationMins - b.totalDurationMins;
    }
    if (params.preference === 'fewest_transfers') {
      return a.transferCount - b.transferCount || a.totalDurationMins - b.totalDurationMins;
    }
    return a.totalDurationMins - b.totalDurationMins || a.totalFareInr - b.totalFareInr;
  });

  return { options, usedGoogle: options.length > 0 };
}
