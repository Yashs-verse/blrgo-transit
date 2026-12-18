'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { LocateFixed, WifiOff } from 'lucide-react';
import type { JourneyLeg, LatLngPoint, Stop } from '@/types/transit';
import type { TransitMapProps } from './TransitMap';

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];
const BENGALURU_ZOOM = 12;
const BENGALURU_MIN_LAT = 12.68;
const BENGALURU_MAX_LAT = 13.34;
const BENGALURU_MIN_LNG = 77.32;
const BENGALURU_MAX_LNG = 77.88;
const BENGALURU_BOUNDS: L.LatLngBoundsExpression = [
  [BENGALURU_MIN_LAT, BENGALURU_MIN_LNG],
  [BENGALURU_MAX_LAT, BENGALURU_MAX_LNG],
];

function isInsideBengaluru(point: LatLngPoint | null | undefined): point is LatLngPoint {
  return (
    !!point &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= BENGALURU_MIN_LAT &&
    point.lat <= BENGALURU_MAX_LAT &&
    point.lng >= BENGALURU_MIN_LNG &&
    point.lng <= BENGALURU_MAX_LNG
  );
}

function isValidCoordinate(point: LatLngPoint | null | undefined): point is LatLngPoint {
  return (
    !!point &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}

function getShortStopName(name: string): string {
  return name.split('(')[0].trim();
}

function createJourneyStopIcon(colorHex: string): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    html: `<div class="transit-stop-pin" style="width:14px;height:14px;display:flex;align-items:center;justify-content:center;"><span style="width:10px;height:10px;border-radius:9999px;background:#FFFFFF;border:2.5px solid ${colorHex};box-shadow:0 1px 4px rgba(15,23,42,0.28);"></span></div>`,
  });
}

function createInspectedIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: '<div class="transit-stop-pin" style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;"><span class="animate-ping" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(15,118,110,0.28);"></span><span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#0F766E;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.28);"></span></div>',
  });
}

function createOriginIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: '<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;"><span class="blrgo-origin-ripple" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(16,185,129,0.36);"></span><span style="position:relative;width:18px;height:18px;border-radius:9999px;background:#10B981;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;"><span style="width:5px;height:5px;border-radius:9999px;background:#FFFFFF;"></span></span></div>',
  });
}

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: '<div class="blrgo-pin-drop" style="width:24px;height:24px;display:flex;align-items:center;justify-content:center;"><span style="width:18px;height:18px;border-radius:9999px;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;"><span style="width:5px;height:5px;border-radius:9999px;background:#FFFFFF;"></span></span></div>',
  });
}

function createTransferHubIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: '<div style="width:22px;height:22px;display:flex;align-items:center;justify-content:center;"><span style="width:16px;height:16px;border-radius:9999px;background:#FFFFFF;border:3px solid #0F172A;box-shadow:0 2px 8px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;"><span style="width:5px;height:5px;border-radius:9999px;background:#0F172A;"></span></span></div>',
  });
}

function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: '<div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;"><span class="animate-ping" style="position:absolute;width:26px;height:26px;border-radius:9999px;background:rgba(37,99,235,0.34);"></span><span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(37,99,235,0.45);"></span></div>',
  });
}

function getLegStrokeStyle(leg: JourneyLeg): {
  color: string;
  dashArray?: string;
  casingDashArray?: string;
} {
  switch (leg.mode) {
    case 'bus':
      return { color: '#2563EB' };
    case 'metro': {
      if (
        leg.serviceTier === 'metro_purple' ||
        leg.routeId?.includes('purple') ||
        leg.colorHex?.toUpperCase() === '#7C3AED'
      ) {
        return { color: '#7C3AED' };
      }
      if (
        leg.serviceTier === 'metro_yellow' ||
        leg.routeId?.includes('yellow') ||
        leg.colorHex?.toUpperCase() === '#CA8A04'
      ) {
        return { color: '#CA8A04' };
      }
      if (
        leg.serviceTier === 'metro_pink' ||
        leg.routeId?.includes('pink') ||
        leg.colorHex?.toUpperCase() === '#DB2777'
      ) {
        return { color: '#DB2777' };
      }
      return { color: '#16A34A' };
    }
    case 'connector':
      return { color: '#F97316', dashArray: '8 8' };
    case 'walk':
      return { color: '#64748B', dashArray: '2 7', casingDashArray: '2 7' };
    default:
      return { color: leg.colorHex || '#2563EB' };
  }
}

function buildLegPositions(leg: JourneyLeg): [number, number][] {
  const raw: LatLngPoint[] = [
    leg.fromLatLng,
    ...leg.intermediateStops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    leg.toLatLng,
  ];

  const deduped: [number, number][] = [];
  for (const pt of raw) {
    if (!isValidCoordinate(pt)) continue;
    const prev = deduped[deduped.length - 1];
    if (!prev || prev[0] !== pt.lat || prev[1] !== pt.lng) {
      deduped.push([pt.lat, pt.lng]);
    }
  }
  return deduped;
}

function getResponsiveFitPadding(): {
  paddingTopLeft: [number, number];
  paddingBottomRight: [number, number];
} {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return {
      paddingTopLeft: [448, 56],
      paddingBottomRight: [72, 56],
    };
  }
  const bottomPad =
    typeof window !== 'undefined'
      ? Math.min(420, Math.round(window.innerHeight * 0.48))
      : 340;
  return {
    paddingTopLeft: [36, 48],
    paddingBottomRight: [36, bottomPad],
  };
}

function MapClickPicker({
  enabled,
  onPick,
}: {
  enabled: boolean;
  onPick?: (point: LatLngPoint) => void;
}) {
  useMapEvents({
    click(e) {
      if (enabled && onPick) {
        const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
        if (isInsideBengaluru(pt)) {
          onPick(pt);
        }
      }
    },
  });
  return null;
}

interface MapViewportSyncProps {
  selectedOption: TransitMapProps['selectedOption'];
  originPoint?: LatLngPoint | null;
  destinationPoint?: LatLngPoint | null;
  inspectedStop: Stop | null;
  nearbyStopsToShow: Stop[];
  userLocation: LatLngPoint | null;
  activeLegIndex?: number;
  recenterSignal: number;
}

function MapViewportSync({
  selectedOption,
  originPoint,
  destinationPoint,
  inspectedStop,
  nearbyStopsToShow,
  userLocation,
  activeLegIndex,
  recenterSignal,
}: MapViewportSyncProps) {
  const map = useMap();
  const prevOptionIdRef = useRef<string | null>(null);
  const prevLegIndexRef = useRef<number | undefined>(undefined);
  const prevInspectedRef = useRef<string | null>(null);
  const pendingFitRef = useRef(false);

  const collectViewportPoints = useCallback(
    (legIndexOverride?: number): LatLngPoint[] => {
      const points: LatLngPoint[] = [];

      if (
        selectedOption &&
        typeof legIndexOverride === 'number' &&
        selectedOption.legs[legIndexOverride]
      ) {
        const leg = selectedOption.legs[legIndexOverride];
        if (isValidCoordinate(leg.fromLatLng)) points.push(leg.fromLatLng);
        for (const stop of leg.intermediateStops) {
          if (isValidCoordinate(stop)) points.push({ lat: stop.lat, lng: stop.lng });
        }
        if (isValidCoordinate(leg.toLatLng)) points.push(leg.toLatLng);
        return points;
      }

      if (selectedOption && selectedOption.legs.length > 0) {
        for (const leg of selectedOption.legs) {
          if (isValidCoordinate(leg.fromLatLng)) points.push(leg.fromLatLng);
          for (const stop of leg.intermediateStops) {
            if (isValidCoordinate(stop)) points.push({ lat: stop.lat, lng: stop.lng });
          }
          if (isValidCoordinate(leg.toLatLng)) points.push(leg.toLatLng);
        }
      }

      if (isValidCoordinate(originPoint)) points.push(originPoint);
      if (isValidCoordinate(destinationPoint)) points.push(destinationPoint);

      if (points.length === 0 && nearbyStopsToShow.length > 0) {
        for (const s of nearbyStopsToShow) {
          if (isValidCoordinate(s)) points.push({ lat: s.lat, lng: s.lng });
        }
      }

      if (isInsideBengaluru(userLocation)) points.push(userLocation);
      return points;
    },
    [selectedOption, originPoint, destinationPoint, nearbyStopsToShow, userLocation],
  );

  const applyFit = useCallback(
    (legIndexOverride?: number) => {
      const container = map.getContainer();
      if (container.clientWidth === 0 || container.clientHeight === 0) {
        pendingFitRef.current = true;
        return;
      }
      pendingFitRef.current = false;

      const points = collectViewportPoints(legIndexOverride);
      if (points.length === 0) {
        map.setView(BENGALURU_CENTER, BENGALURU_ZOOM, { animate: true });
        return;
      }

      if (points.length === 1) {
        map.setView([points[0].lat, points[0].lng], 14, { animate: true });
        return;
      }

      const bounds = L.latLngBounds(points.map((pt) => [pt.lat, pt.lng] as [number, number]));
      if (bounds.isValid()) {
        const { paddingTopLeft, paddingBottomRight } = getResponsiveFitPadding();
        map.fitBounds(bounds, {
          paddingTopLeft,
          paddingBottomRight,
          maxZoom: 15,
          animate: true,
        });
      }
    },
    [map, collectViewportPoints],
  );

  useEffect(() => {
    const container = map.getContainer();
    let rafId: number | null = null;
    let wasZeroSized = container.clientWidth === 0 || container.clientHeight === 0;

    const observer = new ResizeObserver(() => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        const hasDimensions = container.clientWidth > 0 && container.clientHeight > 0;
        map.invalidateSize({ animate: false });
        if (hasDimensions && (wasZeroSized || pendingFitRef.current)) {
          wasZeroSized = false;
          applyFit();
        } else if (!hasDimensions) {
          wasZeroSized = true;
        }
      });
    });

    observer.observe(container);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      observer.disconnect();
    };
  }, [map, applyFit]);

  useEffect(() => {
    if (inspectedStop && inspectedStop.id !== prevInspectedRef.current) {
      prevInspectedRef.current = inspectedStop.id;
      if (isValidCoordinate(inspectedStop)) {
        map.panTo([inspectedStop.lat, inspectedStop.lng], { animate: true });
        return;
      }
    }
    prevInspectedRef.current = inspectedStop?.id ?? null;
  }, [inspectedStop, map]);

  useEffect(() => {
    const currentOptionId = selectedOption?.id ?? null;
    const sameOption =
      currentOptionId !== null && currentOptionId === prevOptionIdRef.current;
    const legChangedWithinSameOption =
      sameOption &&
      typeof activeLegIndex === 'number' &&
      activeLegIndex !== prevLegIndexRef.current;

    prevOptionIdRef.current = currentOptionId;
    prevLegIndexRef.current = activeLegIndex;

    if (legChangedWithinSameOption) {
      applyFit(activeLegIndex);
      return;
    }

    applyFit();
  }, [
    selectedOption,
    originPoint,
    destinationPoint,
    nearbyStopsToShow,
    userLocation,
    activeLegIndex,
    recenterSignal,
    applyFit,
  ]);

  return null;
}

interface RenderedLegPolyline {
  key: string;
  positions: [number, number][];
  color: string;
  dashArray?: string;
  casingDashArray?: string;
  weight: number;
  opacity: number;
  casingOpacity: number;
}

function slicePolylineByProgress(
  coords: [number, number][],
  progress: number,
): [number, number][] {
  if (progress >= 0.999 || coords.length < 2) return coords;
  const clamped = Math.max(0.02, progress);

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const d = Math.hypot(
      coords[i][0] - coords[i - 1][0],
      coords[i][1] - coords[i - 1][1],
    );
    total += d;
    cum.push(total);
  }
  if (total <= 0) return coords;

  const target = total * clamped;
  const out: [number, number][] = [coords[0]];
  for (let i = 1; i < coords.length; i += 1) {
    if (cum[i] < target) {
      out.push(coords[i]);
    } else {
      const segLen = cum[i] - cum[i - 1];
      const frac = segLen > 0 ? (target - cum[i - 1]) / segLen : 0;
      out.push([
        coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * frac,
        coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * frac,
      ]);
      break;
    }
  }
  return out;
}

function AnimatedRoutePolylines({
  legPolylines,
}: {
  legPolylines: RenderedLegPolyline[];
}) {
  const [drawProgress, setDrawProgress] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return 1;
    }
    return 0.06;
  });

  const hasPolylines = legPolylines.length > 0;
  useEffect(() => {
    if (!hasPolylines) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const DURATION_MS = 560;
    let frameId = 0;
    let startTime: number | null = null;

    const step = (now: number) => {
      if (startTime === null) startTime = now;
      const t = Math.min(1, (now - startTime) / DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      setDrawProgress(eased);
      if (t < 1) {
        frameId = window.requestAnimationFrame(step);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [hasPolylines]);

  const totalLegs = legPolylines.length;
  const animatedLegs = useMemo(() => {
    if (drawProgress >= 0.999 || totalLegs === 0) return legPolylines;
    return legPolylines
      .map((item, idx) => {
        const start = idx / totalLegs;
        const end = (idx + 1) / totalLegs;
        const legProgress = Math.max(
          0,
          Math.min(1, (drawProgress - start) / Math.max(0.001, end - start)),
        );
        if (legProgress <= 0) return null;
        return {
          ...item,
          positions: slicePolylineByProgress(item.positions, legProgress),
        };
      })
      .filter((x): x is RenderedLegPolyline => x !== null && x.positions.length >= 2);
  }, [legPolylines, drawProgress, totalLegs]);

  return (
    <>
      {/* White casing underneath each leg polyline */}
      {animatedLegs.map((item) => (
        <Polyline
          key={`${item.key}-casing`}
          positions={item.positions}
          pathOptions={{
            color: '#FFFFFF',
            weight: item.weight + 4,
            opacity: item.casingOpacity,
            dashArray: item.casingDashArray,
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
      ))}

      {/* Mode-colored route polylines */}
      {animatedLegs.map((item) => (
        <Polyline
          key={item.key}
          positions={item.positions}
          pathOptions={{
            color: item.color,
            weight: item.weight,
            opacity: item.opacity,
            dashArray: item.dashArray,
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
      ))}
    </>
  );
}

export default function TransitMapInner({
  selectedOption,
  originStopId,
  destinationStopId,
  originPoint,
  destinationPoint,
  originLabel,
  destinationLabel,
  inspectedStop,
  nearbyStopsToShow = [],
  userLocation,
  activeLegIndex,
  onSelectStop,
  pickMode,
  onPickCoordinate,
}: TransitMapProps) {
  const [tileError, setTileError] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [snappedByKey, setSnappedByKey] = useState<
    Record<string, [number, number][]>
  >({});
  const snappedCacheRef = useRef<Map<string, [number, number][]>>(new Map());

  useEffect(() => {
    if (!selectedOption || selectedOption.legs.length === 0) return;
    let cancelled = false;

    const pendingLegs = selectedOption.legs
      .map((leg, index) => ({
        key: `${selectedOption.id}-leg-${index}`,
        mode: leg.mode,
        hasPresetPath: Boolean(leg.pathCoords && leg.pathCoords.length >= 2),
        points: [
          leg.fromLatLng,
          ...leg.intermediateStops.map((stop) => ({
            lat: stop.lat,
            lng: stop.lng,
          })),
          leg.toLatLng,
        ].filter((pt) => isValidCoordinate(pt)),
      }))
      .filter(
        (item) =>
          !item.hasPresetPath &&
          item.mode !== 'metro' &&
          item.points.length >= 2 &&
          !snappedCacheRef.current.has(item.key),
      );

    if (pendingLegs.length === 0) return;

    fetch('/api/road-path', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ legs: pendingLegs }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            paths?: Array<{ key: string; coordinates: [number, number][] }>;
          } | null,
        ) => {
          if (cancelled || !payload?.paths) return;
          const updates: Record<string, [number, number][]> = {};
          for (const item of payload.paths) {
            if (Array.isArray(item.coordinates) && item.coordinates.length >= 2) {
              snappedCacheRef.current.set(item.key, item.coordinates);
              updates[item.key] = item.coordinates;
            }
          }
          if (Object.keys(updates).length > 0) {
            setSnappedByKey((prev) => ({ ...prev, ...updates }));
          }
        },
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selectedOption]);

  const icons = useMemo(
    () => ({
      origin: createOriginIcon(),
      destination: createDestinationIcon(),
      transfer: createTransferHubIcon(),
      userGps: createUserGpsIcon(),
      inspected: createInspectedIcon(),
      dotBus: createJourneyStopIcon('#2563EB'),
      dotGreen: createJourneyStopIcon('#16A34A'),
      dotPurple: createJourneyStopIcon('#7C3AED'),
      dotYellow: createJourneyStopIcon('#CA8A04'),
      dotPink: createJourneyStopIcon('#DB2777'),
      dotNearby: createJourneyStopIcon('#0F766E'),
    }),
    [],
  );

  // Extract ONLY stops/stations lying along the selected journey (and optional nearby stops if Nearby is open)
  const journeyNodes = useMemo(() => {
    const nodes: Array<{
      stop: Stop;
      role: 'transfer' | 'intermediate' | 'nearby';
      colorKey: 'dotBus' | 'dotGreen' | 'dotPurple' | 'dotYellow' | 'dotPink' | 'dotNearby';
    }> = [];
    const seen = new Set<string>();

    if (originStopId) seen.add(originStopId);
    if (destinationStopId) seen.add(destinationStopId);

    if (selectedOption) {
      for (let i = 0; i < selectedOption.legs.length; i += 1) {
        const leg = selectedOption.legs[i];
        const stroke = getLegStrokeStyle(leg);
        const colorKey =
          stroke.color === '#16A34A'
            ? 'dotGreen'
            : stroke.color === '#7C3AED'
              ? 'dotPurple'
              : stroke.color === '#CA8A04'
                ? 'dotYellow'
                : stroke.color === '#DB2777'
                  ? 'dotPink'
                  : 'dotBus';

        // Transfer / boarding / alighting stops lying on the journey
        if (leg.fromStopId && !seen.has(leg.fromStopId)) {
          seen.add(leg.fromStopId);
          nodes.push({
            stop: {
              id: leg.fromStopId,
              name: leg.fromName,
              area: '',
              lat: leg.fromLatLng.lat,
              lng: leg.fromLatLng.lng,
              landmark: leg.landmarkCue ?? '',
              aliases: [],
              is_interchange: true,
              has_shelter: true,
              has_seating: false,
              has_lighting: true,
              is_metro_interchange: leg.mode === 'metro',
              is_wheelchair_accessible: false,
            },
            role: 'transfer',
            colorKey,
          });
        }

        for (const st of leg.intermediateStops) {
          if (seen.has(st.id)) continue;
          seen.add(st.id);
          nodes.push({ stop: st, role: 'intermediate', colorKey });
        }

        if (leg.toStopId && !seen.has(leg.toStopId)) {
          seen.add(leg.toStopId);
          nodes.push({
            stop: {
              id: leg.toStopId,
              name: leg.toName,
              area: '',
              lat: leg.toLatLng.lat,
              lng: leg.toLatLng.lng,
              landmark: leg.landmarkCue ?? '',
              aliases: [],
              is_interchange: i < selectedOption.legs.length - 1,
              has_shelter: true,
              has_seating: false,
              has_lighting: true,
              is_metro_interchange: leg.mode === 'metro',
              is_wheelchair_accessible: false,
            },
            role: i < selectedOption.legs.length - 1 ? 'transfer' : 'intermediate',
            colorKey,
          });
        }
      }
    }

    for (const st of nearbyStopsToShow) {
      if (seen.has(st.id)) continue;
      seen.add(st.id);
      nodes.push({ stop: st, role: 'nearby', colorKey: 'dotNearby' });
    }

    return nodes;
  }, [selectedOption, originStopId, destinationStopId, nearbyStopsToShow]);

  const effectiveOriginCoords = useMemo<LatLngPoint | null>(() => {
    if (isValidCoordinate(originPoint)) return originPoint;
    const firstLeg = selectedOption?.legs[0];
    if (firstLeg && isValidCoordinate(firstLeg.fromLatLng)) return firstLeg.fromLatLng;
    return null;
  }, [originPoint, selectedOption]);

  const effectiveDestCoords = useMemo<LatLngPoint | null>(() => {
    if (isValidCoordinate(destinationPoint)) return destinationPoint;
    const lastLeg = selectedOption?.legs[selectedOption.legs.length - 1];
    if (lastLeg && isValidCoordinate(lastLeg.toLatLng)) return lastLeg.toLatLng;
    return null;
  }, [destinationPoint, selectedOption]);

  const legPolylines = useMemo(() => {
    if (!selectedOption) return [];
    const hasFocusedLeg = typeof activeLegIndex === 'number';
    return selectedOption.legs
      .map((leg, index) => {
        const legKey = `${selectedOption.id}-leg-${index}`;
        const positions =
          leg.pathCoords && leg.pathCoords.length >= 2
            ? leg.pathCoords
            : snappedByKey[legKey] ?? buildLegPositions(leg);
        const stroke = getLegStrokeStyle(leg);
        const isActive = hasFocusedLeg ? activeLegIndex === index : true;
        return {
          key: legKey,
          leg,
          index,
          positions,
          color: stroke.color,
          dashArray: stroke.dashArray,
          casingDashArray: stroke.casingDashArray,
          weight: hasFocusedLeg && isActive ? 6 : 4.5,
          opacity: hasFocusedLeg ? (isActive ? 0.98 : 0.42) : 0.94,
          casingOpacity: hasFocusedLeg ? (isActive ? 0.95 : 0.5) : 0.92,
        };
      })
      .filter((item) => item.positions.length >= 2);
  }, [selectedOption, activeLegIndex, snappedByKey]);

  return (
    <div
      className={`relative h-full w-full bg-[#F1F5F9] ${pickMode ? 'cursor-crosshair' : ''}`}
      role="region"
      aria-label="Bengaluru live route view"
    >
      <MapContainer
        center={BENGALURU_CENTER}
        zoom={BENGALURU_ZOOM}
        minZoom={10}
        maxZoom={18}
        maxBounds={BENGALURU_BOUNDS}
        maxBoundsViscosity={1.0}
        zoomControl={false}
        className="h-full w-full bg-[#F1F5F9]"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          eventHandlers={{
            tileerror: () => setTileError(true),
            tileload: () => setTileError(false),
          }}
        />

        <ZoomControl position="bottomright" />
        <MapClickPicker enabled={Boolean(pickMode)} onPick={onPickCoordinate} />

        <MapViewportSync
          selectedOption={selectedOption}
          originPoint={effectiveOriginCoords}
          destinationPoint={effectiveDestCoords}
          inspectedStop={inspectedStop}
          nearbyStopsToShow={nearbyStopsToShow}
          userLocation={userLocation}
          activeLegIndex={activeLegIndex}
          recenterSignal={recenterSignal}
        />

        <AnimatedRoutePolylines
          key={selectedOption?.id ?? 'none'}
          legPolylines={legPolylines}
        />

        {/* Only stops/stations lying along the active journey (or requested Nearby view) */}
        {journeyNodes.map(({ stop, role, colorKey }) => {
          const isInspected = inspectedStop?.id === stop.id;
          const icon = isInspected
            ? icons.inspected
            : role === 'transfer'
              ? icons.transfer
              : icons[colorKey];

          return (
            <Marker
              key={`journey-node-${stop.id}`}
              position={[stop.lat, stop.lng]}
              icon={icon}
              zIndexOffset={isInspected ? 720 : role === 'transfer' ? 600 : 450}
              eventHandlers={
                onSelectStop
                  ? { click: () => onSelectStop(stop.id) }
                  : undefined
              }
            >
              <Tooltip
                permanent={isInspected}
                direction="top"
                offset={[0, -9]}
                className="transit-pill-tooltip"
              >
                {role === 'transfer'
                  ? `Transfer · ${getShortStopName(stop.name)}`
                  : getShortStopName(stop.name)}
              </Tooltip>
            </Marker>
          );
        })}

        {/* Origin Pin */}
        {isValidCoordinate(effectiveOriginCoords) && (
          <Marker
            position={[effectiveOriginCoords.lat, effectiveOriginCoords.lng]}
            icon={icons.origin}
            zIndexOffset={760}
            eventHandlers={
              originStopId && onSelectStop
                ? { click: () => onSelectStop(originStopId) }
                : undefined
            }
          >
            <Tooltip
              permanent
              direction="top"
              offset={[0, -12]}
              className="transit-pill-tooltip"
            >
              {getShortStopName(originLabel ?? 'Origin')}
            </Tooltip>
          </Marker>
        )}

        {/* Destination Pin */}
        {isValidCoordinate(effectiveDestCoords) && (
          <Marker
            position={[effectiveDestCoords.lat, effectiveDestCoords.lng]}
            icon={icons.destination}
            zIndexOffset={760}
            eventHandlers={
              destinationStopId && onSelectStop
                ? { click: () => onSelectStop(destinationStopId) }
                : undefined
            }
          >
            <Tooltip
              permanent
              direction="top"
              offset={[0, -12]}
              className="transit-pill-tooltip-dark"
            >
              {getShortStopName(destinationLabel ?? 'Destination')}
            </Tooltip>
          </Marker>
        )}

        {/* User pulsing blue GPS beacon */}
        {isValidCoordinate(userLocation) && (
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={icons.userGps}
            zIndexOffset={800}
          >
            <Tooltip direction="top" offset={[0, -10]} className="transit-pill-tooltip">
              Your location
            </Tooltip>
          </Marker>
        )}
      </MapContainer>

      {/* Sleek Recenter button */}
      <button
        type="button"
        onClick={() => setRecenterSignal((prev) => prev + 1)}
        aria-label="Recenter view"
        title="Recenter view"
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-[900] flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/90 bg-white/90 text-slate-700 shadow-[0_6px_20px_rgba(15,23,42,0.08)] backdrop-blur-xl transition-all hover:bg-white hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:top-auto lg:right-[14px] lg:bottom-[120px]"
      >
        <LocateFixed className="h-4 w-4" aria-hidden="true" />
      </button>

      {tileError && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto absolute top-4 right-16 z-[900] flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-xl lg:right-4"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>Street tiles offline</span>
        </div>
      )}
    </div>
  );
}
