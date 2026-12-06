'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import {
  Accessibility,
  Armchair,
  Lightbulb,
  LocateFixed,
  TrainFront,
  Umbrella,
  WifiOff,
} from 'lucide-react';
import type { JourneyLeg, LatLngPoint, Stop } from '@/types/transit';
import type { TransitMapProps } from './TransitMap';

const CORRIDOR_CENTER: [number, number] = [13.045, 77.59];
const CORRIDOR_ZOOM = 12;

/**
 * Static Leaflet divIcon factories (strictly static markup — zero interpolated stop or user text).
 */
function createOriginIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: '<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;"><span style="width:22px;height:22px;border-radius:9999px;background:#0F766E;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;"><span style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;"></span></span></div>',
  });
}

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: '<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;"><span style="width:22px;height:22px;border-radius:6px;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;"><span style="width:7px;height:7px;border-radius:2px;background:#FFFFFF;"></span></span></div>',
  });
}

function createTransferHubIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
    html: '<div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;"><span style="width:20px;height:20px;border-radius:9999px;background:#FFFFFF;border:3px solid #2563EB;box-shadow:0 2px 6px rgba(37,99,235,0.3);display:flex;align-items:center;justify-content:center;"><span style="width:7px;height:7px;border-radius:9999px;background:#2563EB;"></span></span></div>',
  });
}

function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: '<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;"><span class="animate-ping" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(14,165,233,0.4);"></span><span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#0EA5E9;border:3px solid #FFFFFF;box-shadow:0 1px 6px rgba(14,165,233,0.45);"></span></div>',
  });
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

function getLegStrokeStyle(leg: JourneyLeg): {
  color: string;
  dashArray?: string;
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
      return { color: '#16A34A' };
    }
    case 'walk':
      return { color: '#64748B', dashArray: '6 6' };
    case 'connector':
      return { color: '#D97706', dashArray: '3 6' };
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

interface MapViewportSyncProps {
  stops: Stop[];
  selectedOption: TransitMapProps['selectedOption'];
  originStopId: string | null;
  destinationStopId: string | null;
  userLocation: LatLngPoint | null;
  activeLegIndex?: number;
  recenterSignal: number;
}

function MapViewportSync({
  stops,
  selectedOption,
  originStopId,
  destinationStopId,
  userLocation,
  activeLegIndex,
  recenterSignal,
}: MapViewportSyncProps) {
  const map = useMap();
  const prevOptionIdRef = useRef<string | null>(null);
  const prevLegIndexRef = useRef<number | undefined>(undefined);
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

      if (originStopId) {
        const origin = stops.find((s) => s.id === originStopId);
        if (origin && isValidCoordinate(origin)) {
          points.push({ lat: origin.lat, lng: origin.lng });
        }
      }

      if (destinationStopId) {
        const dest = stops.find((s) => s.id === destinationStopId);
        if (dest && isValidCoordinate(dest)) {
          points.push({ lat: dest.lat, lng: dest.lng });
        }
      }

      if (isValidCoordinate(userLocation)) {
        points.push(userLocation);
      }

      return points;
    },
    [stops, selectedOption, originStopId, destinationStopId, userLocation],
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
        map.setView(CORRIDOR_CENTER, CORRIDOR_ZOOM, { animate: true });
        return;
      }

      if (points.length === 1) {
        map.setView([points[0].lat, points[0].lng], 14, { animate: true });
        return;
      }

      const bounds = L.latLngBounds(points.map((pt) => [pt.lat, pt.lng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 15, animate: true });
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
    originStopId,
    destinationStopId,
    userLocation,
    activeLegIndex,
    recenterSignal,
    applyFit,
  ]);

  return null;
}

interface StopPopupContentProps {
  stop: Stop;
  roleLabel: string | null;
  onSelectStop?: (stopId: string) => void;
}

function StopPopupContent({ stop, roleLabel, onSelectStop }: StopPopupContentProps) {
  const facilities = [
    {
      key: 'shelter',
      label: 'Shelter',
      available: stop.has_shelter,
      ariaLabel: stop.has_shelter ? 'Covered bus shelter available' : 'No bus shelter reported',
      Icon: Umbrella,
    },
    {
      key: 'seating',
      label: 'Seating',
      available: stop.has_seating,
      ariaLabel: stop.has_seating ? 'Seating available' : 'No seating reported',
      Icon: Armchair,
    },
    {
      key: 'lighting',
      label: 'Lighting',
      available: stop.has_lighting,
      ariaLabel: stop.has_lighting ? 'Street lighting available' : 'No lighting reported',
      Icon: Lightbulb,
    },
    {
      key: 'metro',
      label: 'Metro Interchange',
      available: stop.is_metro_interchange,
      ariaLabel: stop.is_metro_interchange
        ? 'Namma Metro interchange available'
        : 'Not a Metro interchange',
      Icon: TrainFront,
    },
    {
      key: 'wheelchair',
      label: 'Wheelchair Access',
      available: stop.is_wheelchair_accessible,
      ariaLabel: stop.is_wheelchair_accessible
        ? 'Wheelchair accessible'
        : 'No wheelchair access reported',
      Icon: Accessibility,
    },
  ];

  return (
    <div className="max-w-[240px] space-y-2.5 break-words text-sm text-slate-800">
      <div className="space-y-0.5">
        {roleLabel && (
          <span className="inline-block rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
            {roleLabel}
          </span>
        )}
        <h3 className="text-sm font-semibold leading-snug text-slate-900">{stop.name}</h3>
        <p className="text-xs font-medium text-slate-500">{stop.area}</p>
      </div>

      <p className="text-xs leading-relaxed text-slate-700">{stop.landmark}</p>

      <div className="grid grid-cols-2 gap-1.5" aria-label="Stop facilities">
        {facilities.map(({ key, label, available, ariaLabel, Icon }) => (
          <span
            key={key}
            aria-label={ariaLabel}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-semibold leading-tight ${
              available
                ? 'border-slate-200 bg-slate-50 text-slate-800'
                : 'border-slate-100 bg-slate-50/50 text-slate-400 opacity-50'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </span>
        ))}
      </div>

      {onSelectStop && (
        <button
          type="button"
          onClick={() => onSelectStop(stop.id)}
          className="min-h-[44px] w-full rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          Select Stop
        </button>
      )}
    </div>
  );
}

export default function TransitMapInner({
  stops,
  selectedOption,
  originStopId,
  destinationStopId,
  userLocation,
  activeLegIndex,
  onSelectStop,
}: TransitMapProps) {
  const [tileError, setTileError] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);

  const originIcon = useMemo(() => createOriginIcon(), []);
  const destinationIcon = useMemo(() => createDestinationIcon(), []);
  const transferHubIcon = useMemo(() => createTransferHubIcon(), []);
  const userGpsIcon = useMemo(() => createUserGpsIcon(), []);

  const activeTransferStopIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedOption || selectedOption.legs.length <= 1) return ids;

    for (let i = 0; i < selectedOption.legs.length - 1; i += 1) {
      const currentLeg = selectedOption.legs[i];
      const nextLeg = selectedOption.legs[i + 1];
      if (currentLeg.toStopId) ids.add(currentLeg.toStopId);
      if (nextLeg.fromStopId) ids.add(nextLeg.fromStopId);
    }

    if (originStopId) ids.delete(originStopId);
    if (destinationStopId) ids.delete(destinationStopId);
    return ids;
  }, [selectedOption, originStopId, destinationStopId]);

  const activeIntermediateStopIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedOption) return ids;
    for (const leg of selectedOption.legs) {
      for (const s of leg.intermediateStops) {
        ids.add(s.id);
      }
    }
    return ids;
  }, [selectedOption]);

  const legPolylines = useMemo(() => {
    if (!selectedOption) return [];
    return selectedOption.legs
      .map((leg, index) => {
        const positions = buildLegPositions(leg);
        const stroke = getLegStrokeStyle(leg);
        const isActive =
          typeof activeLegIndex === 'number' ? activeLegIndex === index : true;
        const hasFocusedLeg = typeof activeLegIndex === 'number';
        return {
          key: `${selectedOption.id}-leg-${index}`,
          leg,
          index,
          positions,
          color: stroke.color,
          dashArray: stroke.dashArray,
          weight: hasFocusedLeg && isActive ? 6 : 4,
          opacity: hasFocusedLeg ? (isActive ? 0.95 : 0.65) : 0.85,
        };
      })
      .filter((item) => item.positions.length >= 2);
  }, [selectedOption, activeLegIndex]);

  return (
    <div
      className="relative h-full min-h-[360px] w-full bg-[#F1F5F9]"
      role="region"
      aria-label="Bengaluru transit corridor map"
    >
      <MapContainer
        center={CORRIDOR_CENTER}
        zoom={CORRIDOR_ZOOM}
        className="h-full w-full bg-[#F1F5F9]"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
          eventHandlers={{
            tileerror: () => setTileError(true),
            tileload: () => setTileError(false),
          }}
        />

        <MapViewportSync
          stops={stops}
          selectedOption={selectedOption}
          originStopId={originStopId}
          destinationStopId={destinationStopId}
          userLocation={userLocation}
          activeLegIndex={activeLegIndex}
          recenterSignal={recenterSignal}
        />

        {legPolylines.map((item) => (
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

        {stops.map((stop) => {
          const isOrigin = stop.id === originStopId;
          const isDestination = stop.id === destinationStopId;
          const isActiveTransfer = activeTransferStopIds.has(stop.id);
          const isOnActiveRoute = activeIntermediateStopIds.has(stop.id);

          if (isOrigin) {
            return (
              <Marker
                key={`origin-${stop.id}`}
                position={[stop.lat, stop.lng]}
                icon={originIcon}
                zIndexOffset={600}
              >
                <Popup maxWidth={260}>
                  <StopPopupContent
                    stop={stop}
                    roleLabel="Origin Stop"
                    onSelectStop={onSelectStop}
                  />
                </Popup>
              </Marker>
            );
          }

          if (isDestination) {
            return (
              <Marker
                key={`dest-${stop.id}`}
                position={[stop.lat, stop.lng]}
                icon={destinationIcon}
                zIndexOffset={600}
              >
                <Popup maxWidth={260}>
                  <StopPopupContent
                    stop={stop}
                    roleLabel="Destination Stop"
                    onSelectStop={onSelectStop}
                  />
                </Popup>
              </Marker>
            );
          }

          if (isActiveTransfer) {
            return (
              <Marker
                key={`transfer-${stop.id}`}
                position={[stop.lat, stop.lng]}
                icon={transferHubIcon}
                zIndexOffset={500}
              >
                <Popup maxWidth={260}>
                  <StopPopupContent
                    stop={stop}
                    roleLabel="Transfer Hub"
                    onSelectStop={onSelectStop}
                  />
                </Popup>
              </Marker>
            );
          }

          return (
            <CircleMarker
              key={`stop-${stop.id}`}
              center={[stop.lat, stop.lng]}
              radius={isOnActiveRoute ? 6 : stop.is_interchange ? 6 : 5}
              pathOptions={{
                color: isOnActiveRoute
                  ? '#0F766E'
                  : stop.is_interchange
                    ? '#2563EB'
                    : '#475569',
                weight: isOnActiveRoute || stop.is_interchange ? 2.5 : 2,
                fillColor: isOnActiveRoute ? '#CCFBF1' : '#FFFFFF',
                fillOpacity: 0.95,
              }}
            >
              <Popup maxWidth={260}>
                <StopPopupContent
                  stop={stop}
                  roleLabel={stop.is_interchange ? 'Corridor Interchange' : null}
                  onSelectStop={onSelectStop}
                />
              </Popup>
            </CircleMarker>
          );
        })}

        {isValidCoordinate(userLocation) && (
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={userGpsIcon}
            zIndexOffset={700}
          >
            <Popup maxWidth={240}>
              <div className="max-w-[240px] break-words text-sm text-slate-800">
                <p className="font-semibold text-slate-900">Your GPS Location</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Used to rank nearest BMTC bus &amp; Namma Metro stops.
                </p>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      <button
        type="button"
        onClick={() => setRecenterSignal((prev) => prev + 1)}
        aria-label="Recenter map on active route or Bengaluru corridor"
        title="Recenter map"
        className="absolute top-3 right-3 z-[1000] flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200/80 bg-white/85 text-slate-700 shadow-sm backdrop-blur-md transition-colors hover:bg-white hover:text-[#0F766E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
      >
        <LocateFixed className="h-5 w-5" aria-hidden="true" />
      </button>

      {tileError && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto absolute top-3 right-16 left-14 z-[1000] flex items-start gap-2 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-md"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
          <span className="break-words">
            Map tiles unavailable offline — stop pins and your Co-Pilot guide remain active.
          </span>
        </div>
      )}

      <div
        aria-label="Map legend"
        className="pointer-events-auto absolute bottom-5 left-3 z-[1000] max-w-[250px] rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md sm:max-w-xs"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-[#2563EB]" aria-hidden="true" />
            BMTC Bus
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-[#16A34A]" aria-hidden="true" />
            Green Metro
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-[#7C3AED]" aria-hidden="true" />
            Purple Metro
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0 w-4 border-t-2 border-dashed border-[#64748B]"
              aria-hidden="true"
            />
            Walk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0 w-4 border-t-2 border-dotted border-[#D97706]"
              aria-hidden="true"
            />
            Connector
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/70 pt-1.5 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-full border border-white bg-[#0F766E] shadow-xs"
              aria-hidden="true"
            />
            Origin
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-sm border border-white bg-[#0F172A] shadow-xs"
              aria-hidden="true"
            />
            Destination
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-full border-2 border-[#2563EB] bg-white"
              aria-hidden="true"
            />
            Hub
          </span>
        </div>
      </div>
    </div>
  );
}
