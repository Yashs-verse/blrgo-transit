import type { LatLngPoint, RouteServiceTier, Stop } from '@/types/transit';

const EARTH_RADIUS_KM = 6371;
const PEDESTRIAN_DETOUR_FACTOR = 1.35;
const WALK_SPEED_METERS_PER_MIN = 75;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Validates that latitude and longitude are finite coordinates within WGS84 bounds.
 */
export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Computes great-circle distance in kilometers between two WGS84 points.
 */
export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  if (!isValidLatLng(a.lat, a.lng) || !isValidLatLng(b.lat, b.lng)) {
    return Infinity;
  }

  if (a.lat === b.lat && a.lng === b.lng) {
    return 0;
  }

  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const clampedH = Math.min(1, Math.max(0, h));

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clampedH));
}

/**
 * Applies Bengaluru's 1.35x urban pedestrian detour factor to straight-line distance.
 */
export function computeWalkDistanceKm(rawKm: number): number {
  if (!Number.isFinite(rawKm) || rawKm <= 0) {
    return 0;
  }
  return rawKm * PEDESTRIAN_DETOUR_FACTOR;
}

/**
 * Estimates walking minutes at 75 m/min after applying the 1.35x urban detour factor.
 */
export function computeWalkMinutes(rawKm: number): number {
  if (!Number.isFinite(rawKm) || rawKm <= 0) {
    return 0;
  }
  return Math.max(
    1,
    Math.ceil((rawKm * PEDESTRIAN_DETOUR_FACTOR * 1000) / WALK_SPEED_METERS_PER_MIN),
  );
}

/**
 * Checks whether a coordinate lies outside the active transit corridor radius.
 */
export function isOutsideCorridor(
  lat: number,
  lng: number,
  stops: Stop[],
  maxKm = 5.0,
): { outside: boolean; nearestStop: Stop | null; nearestKm: number } {
  if (!isValidLatLng(lat, lng) || stops.length === 0) {
    return {
      outside: true,
      nearestStop: null,
      nearestKm: Infinity,
    };
  }

  const point: LatLngPoint = { lat, lng };
  let nearestStop: Stop | null = null;
  let nearestKm = Infinity;

  for (const stop of stops) {
    const dist = haversineDistanceKm(point, { lat: stop.lat, lng: stop.lng });
    if (dist < nearestKm) {
      nearestKm = dist;
      nearestStop = stop;
    }
  }

  return {
    outside: nearestKm > maxKm,
    nearestStop,
    nearestKm,
  };
}

/**
 * Estimates integer INR transit fare using verified BMTC and Namma Metro slabs.
 */
export function estimateTransitFareInr(
  tier: RouteServiceTier,
  distanceKm: number,
): number {
  const dist = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : 0;

  switch (tier) {
    case 'ordinary':
      return Math.round(
        Math.min(44, Math.max(10, 10 + Math.floor(dist / 3) * 5)),
      );
    case 'vajra_ac':
      return Math.round(
        Math.min(90, Math.max(20, 20 + Math.floor(dist / 3) * 10)),
      );
    case 'vayu_vajra':
      return Math.round(
        Math.min(140, Math.max(50, 50 + Math.floor(dist / 3) * 15)),
      );
    case 'metro_green':
    case 'metro_purple': {
      if (dist <= 2) return 10;
      if (dist <= 4) return 20;
      if (dist <= 6) return 30;
      if (dist <= 8) return 40;
      if (dist <= 10) return 50;
      if (dist <= 15) return 60;
      if (dist <= 20) return 70;
      if (dist <= 25) return 80;
      return 90;
    }
  }
}

/**
 * Estimates official Bengaluru RTA meter auto fare (₹36 for first 2 km + ₹18/km).
 */
export function estimateRtaAutoMeterFareInr(distanceKm: number): number {
  const dist = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : 0;
  return dist <= 2 ? 36 : Math.round(36 + (dist - 2) * 18);
}

/**
 * Estimates Rapido bike-taxi fare in INR for connector/fallback comparison.
 */
export function estimateRapidoBikeFareInr(distanceKm: number): number {
  const dist = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : 0;
  return Math.round(15 + dist * 12);
}

/**
 * Estimates Uber Go cab fare in INR for savings calculation and fallback comparison.
 */
export function estimateUberCabFareInr(distanceKm: number): number {
  const dist = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : 0;
  return Math.round(60 + dist * 22);
}
