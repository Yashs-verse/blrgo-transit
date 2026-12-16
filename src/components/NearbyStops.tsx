'use client';

import {
  Accessibility,
  ArrowLeft,
  Bus,
  Clock,
  Footprints,
  Lightbulb,
  MapPin,
  RefreshCw,
  TrainFront,
  Umbrella,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import type {
  NearbyStopResult,
  Route,
  Stop,
  StopDepartureSchedule,
} from '@/types/transit';

export interface StopDetailPanelProps {
  mode: 'nearby' | 'stop';
  inspectedStop: Stop | null;
  inspectedNearbyMeta: NearbyStopResult | null;
  inspectedStopRoutes: Route[];
  inspectedUpcomingDepartures?: StopDepartureSchedule[];
  departureTimeLabel?: string | null;
  isLoadingStopDetail?: boolean;
  nearbyStops: NearbyStopResult[];
  isLoadingNearby: boolean;
  nearbyError: string | null;
  nearbyNotice: string | null;
  originStopId: string | null;
  destinationStopId: string | null;
  onRetryNearby: () => void;
  onInspectStop: (stopId: string) => void;
  onBackToNearby: () => void;
  onSetOrigin: (stopId: string) => void;
  onSetDestination: (stopId: string) => void;
  onClose: () => void;
}

function getRouteBadgeClass(route: Route): string {
  if (route.service_tier === 'metro_green') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
  }
  if (route.service_tier === 'metro_purple') {
    return 'bg-purple-50 text-purple-700 border-purple-200/80';
  }
  if (route.service_tier === 'metro_yellow') {
    return 'bg-amber-50 text-amber-800 border-amber-300/80';
  }
  if (route.service_tier === 'metro_pink') {
    return 'bg-pink-50 text-pink-700 border-pink-200/80';
  }
  return 'bg-blue-50 text-blue-700 border-blue-200/80';
}

function StopFacilitiesRow({ stop }: { stop: Stop }) {
  const facilities = [
    {
      key: 'shelter',
      label: 'Shelter',
      available: stop.has_shelter,
      Icon: Umbrella,
    },
    {
      key: 'lighting',
      label: 'Lighting',
      available: stop.has_lighting,
      Icon: Lightbulb,
    },
    {
      key: 'metro',
      label: 'Metro',
      available: stop.is_metro_interchange,
      Icon: TrainFront,
    },
    {
      key: 'accessible',
      label: 'Accessible',
      available: stop.is_wheelchair_accessible,
      Icon: Accessibility,
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label="Stop facilities">
      {facilities.map(({ key, label, available, Icon }) => (
        <div
          key={key}
          title={available ? `${label} available` : `No ${label.toLowerCase()} reported`}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-center',
            available
              ? 'border-slate-200/80 bg-slate-50/80 text-slate-800'
              : 'border-slate-100 bg-slate-50/40 text-slate-400 opacity-45',
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-tight">{label}</span>
        </div>
      ))}
    </div>
  );
}

function NearbySkeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading nearby stops">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="space-y-2 rounded-xl border border-slate-200/80 bg-white/80 p-3 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-36 rounded bg-slate-200/80" />
            <div className="h-4 w-16 rounded-full bg-slate-100" />
          </div>
          <div className="h-3 w-48 rounded bg-slate-100" />
          <div className="flex gap-1.5">
            <div className="h-5 w-12 rounded bg-blue-100/70" />
            <div className="h-5 w-12 rounded bg-blue-100/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NearbyStops({
  mode,
  inspectedStop,
  inspectedNearbyMeta,
  inspectedStopRoutes,
  inspectedUpcomingDepartures = [],
  departureTimeLabel,
  isLoadingStopDetail,
  nearbyStops,
  isLoadingNearby,
  nearbyError,
  nearbyNotice,
  originStopId,
  destinationStopId,
  onRetryNearby,
  onInspectStop,
  onBackToNearby,
  onSetOrigin,
  onSetDestination,
  onClose,
}: StopDetailPanelProps) {
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  if (mode === 'stop' && inspectedStop) {
    const busRoutes = inspectedStopRoutes.filter((r) => r.mode === 'bus');
    const metroRoutes = inspectedStopRoutes.filter((r) => r.mode === 'metro');
    const isOrigin = originStopId === inspectedStop.id;
    const isDestination = destinationStopId === inspectedStop.id;

    return (
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {nearbyStops.length > 0 && (
              <button
                type="button"
                onClick={onBackToNearby}
                className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                <span>Nearby stops</span>
              </button>
            )}
            <h3 className="text-[15px] font-bold tracking-tight text-slate-900">
              {inspectedStop.name}
            </h3>
            <p className="text-xs font-medium text-slate-500">{inspectedStop.area}</p>
          </div>

          <div className="flex items-center gap-1.5">
            {inspectedNearbyMeta && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                <Footprints className="h-3 w-3" aria-hidden="true" />
                {inspectedNearbyMeta.walkKm.toFixed(1)} km · {inspectedNearbyMeta.walkMins} min
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close stop details"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-600">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{inspectedStop.landmark}</span>
        </p>

        {/* Passing Routes */}
        {isLoadingStopDetail ? (
          <div className="flex gap-1.5 animate-pulse" aria-label="Loading passing routes">
            <div className="h-5 w-12 rounded bg-blue-100/70" />
            <div className="h-5 w-14 rounded bg-blue-100/70" />
            <div className="h-5 w-12 rounded bg-blue-100/70" />
          </div>
        ) : (busRoutes.length > 0 || metroRoutes.length > 0) && (
          <div className="space-y-1.5">
            {busRoutes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <Bus className="h-3 w-3" aria-hidden="true" />
                </span>
                {busRoutes.slice(0, 18).map((route) => (
                  <span
                    key={route.id}
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      getRouteBadgeClass(route),
                    )}
                  >
                    {route.code}
                  </span>
                ))}
                {busRoutes.length > 18 && (
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    +{busRoutes.length - 18} more
                  </span>
                )}
              </div>
            )}

            {metroRoutes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <TrainFront className="h-3 w-3" aria-hidden="true" />
                </span>
                {metroRoutes.map((route) => (
                  <span
                    key={route.id}
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 text-[11px] font-semibold',
                      getRouteBadgeClass(route),
                    )}
                  >
                    {route.code === 'GREEN-LINE'
                      ? 'Green Line'
                      : route.code === 'PURPLE-LINE'
                        ? 'Purple Line'
                        : route.code === 'YELLOW-LINE'
                          ? 'Yellow Line'
                          : route.code === 'PINK-LINE'
                            ? 'Pink Line'
                            : route.code}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Upcoming Scheduled Departures */}
        {!isLoadingStopDetail && inspectedUpcomingDepartures.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                Upcoming departures{departureTimeLabel ? ` (${departureTimeLabel})` : ''}
              </span>
              <span className="text-[10px] font-medium text-slate-400">GTFS</span>
            </div>
            <div className="space-y-1">
              {inspectedUpcomingDepartures.slice(0, 5).map((dep) => (
                <div
                  key={`${dep.routeId}-${dep.destinationName}`}
                  className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold',
                        dep.mode === 'metro'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-blue-200 bg-blue-50 text-blue-700',
                      )}
                    >
                      {dep.routeCode}
                    </span>
                    <span className="truncate text-slate-600">→ {dep.destinationName}</span>
                  </div>
                  <span className="shrink-0 font-semibold text-slate-800">
                    {dep.serviceStatus === 'after_hours'
                      ? `Next ${dep.nextDepartures[0]}`
                      : dep.waitMins === 0
                        ? 'Now'
                        : `${dep.nextDepartures[0]} (${dep.waitMins}m)`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Facility Icons */}
        <StopFacilitiesRow stop={inspectedStop} />

        {/* Quick Set Origin / Destination */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onSetOrigin(inspectedStop.id)}
            className={cn(
              'rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
              isOrigin
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            {isOrigin ? 'Origin Selected' : 'Set as Origin'}
          </button>

          <button
            type="button"
            onClick={() => onSetDestination(inspectedStop.id)}
            className={cn(
              'rounded-xl px-3 py-2 text-xs font-semibold transition-colors',
              isDestination
                ? 'bg-slate-800 text-white'
                : 'bg-slate-900 text-white hover:bg-slate-800',
            )}
          >
            {isDestination ? 'Destination Selected' : 'Go Here'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold tracking-tight text-slate-900">
            Nearby Stops
          </h3>
          {nearbyNotice && (
            <p className="text-[11px] text-slate-500">{nearbyNotice}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={accessibleOnly}
            onClick={() => setAccessibleOnly((prev) => !prev)}
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors',
              accessibleOnly
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900',
            )}
          >
            <Accessibility className="h-3 w-3" aria-hidden="true" />
            <span>Accessible</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close nearby stops"
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isLoadingNearby && <NearbySkeleton />}

      {!isLoadingNearby && nearbyError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2.5 text-xs text-rose-800"
        >
          <span>{nearbyError}</span>
          <button
            type="button"
            onClick={onRetryNearby}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!isLoadingNearby && !nearbyError && (
        <div className="space-y-2.5">
          {(accessibleOnly
            ? nearbyStops.filter((item) => item.stop.is_wheelchair_accessible)
            : nearbyStops
          ).length === 0 && accessibleOnly && (
            <p className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-800">
              No wheelchair-tagged stops found in this set — turn off Accessible to view all stops.
            </p>
          )}
          {(accessibleOnly
            ? nearbyStops.filter((item) => item.stop.is_wheelchair_accessible)
            : nearbyStops
          ).map((item) => {
            const isSelectedOrigin = item.stop.id === originStopId;
            return (
              <div
                key={item.stop.id}
                className={cn(
                  'rounded-xl border bg-white/95 p-3 transition-all',
                  isSelectedOrigin
                    ? 'border-emerald-600 ring-1 ring-emerald-600'
                    : 'border-slate-200/85 hover:border-slate-300',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectStop(item.stop.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[13px] font-bold tracking-tight text-slate-900">
                      {item.stop.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.stop.area}
                    </p>
                  </button>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                    <Footprints className="h-3 w-3" aria-hidden="true" />
                    {item.walkKm.toFixed(1)} km · {item.walkMins} min
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {item.routes.slice(0, 5).map((route) => (
                    <span
                      key={route.id}
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        getRouteBadgeClass(route),
                      )}
                    >
                      {route.code === 'GREEN-LINE'
                        ? 'Green'
                        : route.code === 'PURPLE-LINE'
                          ? 'Purple'
                          : route.code}
                    </span>
                  ))}
                </div>

                {item.upcomingDepartures && item.upcomingDepartures.length > 0 && (
                  <div className="mt-2 space-y-0.5 rounded-lg bg-slate-50/90 px-2 py-1.5 text-[10px] tabular-nums">
                    {item.upcomingDepartures.slice(0, 2).map((dep) => (
                      <div
                        key={`${item.stop.id}-${dep.routeId}`}
                        className="flex items-center justify-between gap-2 text-slate-600"
                      >
                        <span className="truncate font-semibold text-slate-700">
                          {dep.routeCode} → {dep.destinationName}
                        </span>
                        <span className="shrink-0 font-semibold text-emerald-700">
                          {dep.serviceStatus === 'after_hours'
                            ? `Next ${dep.nextDepartures[0]}`
                            : `${dep.nextDepartures[0]} · ${dep.waitMins}m`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2.5">
                  <StopFacilitiesRow stop={item.stop} />
                </div>

                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetOrigin(item.stop.id)}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {isSelectedOrigin ? 'Origin' : 'Start here'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetDestination(item.stop.id)}
                    className="flex-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                  >
                    Go here
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
