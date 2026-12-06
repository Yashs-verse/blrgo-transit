'use client';

import {
  Accessibility,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Bus,
  Footprints,
  Lightbulb,
  MapPin,
  TrainFront,
  TriangleAlert,
  Umbrella,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { LatLngPoint, NearbyStopResult, Route, Stop } from '@/types/transit';

export interface NearbyStopsProps {
  originNearby: NearbyStopResult[];
  destinationNearby: NearbyStopResult[];
  selectedOriginStopId: string | null;
  selectedDestinationStopId: string | null;
  userLocation: LatLngPoint | null;
  outsideCorridor: boolean;
  onSelectOriginStop: (stopId: string) => void;
  onSelectDestinationStop: (stopId: string) => void;
  onContinueToRoutes: () => void;
  onBackToSearch: () => void;
}

function getRouteBadgeStyle(route: Route): string {
  if (route.service_tier === 'metro_green') {
    return 'bg-[#F0FDF4] text-[#15803D] border-green-200/80';
  }
  if (route.service_tier === 'metro_purple') {
    return 'bg-[#F5F3FF] text-[#6D28D9] border-purple-200/80';
  }
  return 'bg-[#EFF6FF] text-[#1D4ED8] border-blue-200/80';
}

interface FacilitySlot {
  key: keyof Pick<
    Stop,
    | 'has_shelter'
    | 'has_seating'
    | 'has_lighting'
    | 'is_metro_interchange'
    | 'is_wheelchair_accessible'
  >;
  availableLabel: string;
  unavailableLabel: string;
  shortLabel: string;
  Icon: typeof Umbrella;
}

const FACILITY_SLOTS: FacilitySlot[] = [
  {
    key: 'has_shelter',
    availableLabel: 'Covered shelter available',
    unavailableLabel: 'No covered shelter reported',
    shortLabel: 'Shelter',
    Icon: Umbrella,
  },
  {
    key: 'has_seating',
    availableLabel: 'Seating bench available',
    unavailableLabel: 'No seating reported',
    shortLabel: 'Seating',
    Icon: Armchair,
  },
  {
    key: 'has_lighting',
    availableLabel: 'Street lighting available',
    unavailableLabel: 'No lighting reported',
    shortLabel: 'Lighting',
    Icon: Lightbulb,
  },
  {
    key: 'is_metro_interchange',
    availableLabel: 'Metro interchange hub',
    unavailableLabel: 'No direct metro interchange',
    shortLabel: 'Metro Hub',
    Icon: TrainFront,
  },
  {
    key: 'is_wheelchair_accessible',
    availableLabel: 'Wheelchair accessible',
    unavailableLabel: 'No wheelchair access reported',
    shortLabel: 'Accessible',
    Icon: Accessibility,
  },
];

interface StopGroupSectionProps {
  title: string;
  subtitle: string;
  items: NearbyStopResult[];
  selectedStopId: string | null;
  onSelectStop: (stopId: string) => void;
}

function StopGroupSection({
  title,
  subtitle,
  items,
  selectedStopId,
  onSelectStop,
}: StopGroupSectionProps) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[20px] font-semibold leading-[1.2] text-slate-900">
          {title}
        </h2>
        <p className="mt-1 text-[16px] font-normal leading-[1.5] text-slate-600">
          {subtitle}
        </p>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const isSelected = item.stop.id === selectedStopId;
          const busRoutes = item.routes.filter((r) => r.mode === 'bus');
          const metroRoutes = item.routes.filter((r) => r.mode === 'metro');

          return (
            <button
              key={item.stop.id}
              type="button"
              onClick={() => onSelectStop(item.stop.id)}
              aria-pressed={isSelected}
              className={cn(
                'w-full rounded-2xl border bg-white/92 p-4 text-left shadow-sm transition-all focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                isSelected
                  ? 'border-[#0F766E] ring-2 ring-[#0F766E]'
                  : 'border-slate-200/80 hover:border-slate-300',
              )}
            >
              {/* Header row: stop name + walk distance/time */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[16px] font-semibold leading-[1.35] text-slate-900 break-words">
                      {item.stop.name}
                    </span>
                    {isSelected && (
                      <span className="rounded-full bg-[#0F766E] px-2 py-0.5 text-[12px] font-semibold text-white">
                        Selected
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] font-semibold text-slate-500">
                    {item.stop.area}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 font-mono tabular-nums">
                  <Footprints className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>
                    {item.walkKm.toFixed(1)} km · {item.walkMins} min
                  </span>
                </div>
              </div>

              {/* Plain-English landmark */}
              <p className="mt-2 flex items-start gap-1.5 text-[16px] font-normal leading-[1.5] text-slate-700 break-words">
                <MapPin className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{item.stop.landmark}</span>
              </p>

              {/* >1 km Smart Hybrid connector notice */}
              {item.requiresConnector && (
                <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FFFBEB] px-3 py-2 text-[12px] font-semibold leading-[1.35] text-[#B45309]">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Stop is {item.rawKm.toFixed(1)} km away (&gt;1 km) — Smart Hybrid
                    first/last-mile connector options will be included.
                  </span>
                </div>
              )}

              {/* Grouped BMTC Bus & Namma Metro Route Badges */}
              <div className="mt-3 space-y-1.5">
                {busRoutes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-500">
                      <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                      BMTC:
                    </span>
                    {busRoutes.map((route) => (
                      <span
                        key={route.id}
                        className={cn(
                          'rounded-lg border px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                          getRouteBadgeStyle(route),
                        )}
                      >
                        {route.code}
                      </span>
                    ))}
                  </div>
                )}

                {metroRoutes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-500">
                      <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
                      Metro:
                    </span>
                    {metroRoutes.map((route) => (
                      <span
                        key={route.id}
                        className={cn(
                          'rounded-lg border px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                          getRouteBadgeStyle(route),
                        )}
                      >
                        {route.code}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Fixed 5-slot facility icon grid */}
              <div
                aria-label="Stop facilities"
                className="mt-3 grid grid-cols-5 gap-1.5 border-t border-slate-100 pt-3"
              >
                {FACILITY_SLOTS.map((slot) => {
                  const available = Boolean(item.stop[slot.key]);
                  const Icon = slot.Icon;
                  const label = available ? slot.availableLabel : slot.unavailableLabel;
                  return (
                    <div
                      key={slot.key}
                      role="img"
                      aria-label={label}
                      title={label}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1 rounded-lg bg-slate-50 px-1 py-1.5 text-center',
                        available ? 'text-slate-700' : 'text-slate-400 opacity-30',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="text-[12px] font-semibold leading-[1.15]">
                        {slot.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function NearbyStops({
  originNearby,
  destinationNearby,
  selectedOriginStopId,
  selectedDestinationStopId,
  userLocation,
  outsideCorridor,
  onSelectOriginStop,
  onSelectDestinationStop,
  onContinueToRoutes,
  onBackToSearch,
}: NearbyStopsProps) {
  return (
    <div className="space-y-6">
      {outsideCorridor && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-[#FFFBEB] p-3.5 text-[16px] font-normal leading-[1.5] text-slate-800"
        >
          <TriangleAlert
            className="mt-1 h-4 w-4 shrink-0 text-[#DC2626]"
            aria-hidden="true"
          />
          <span>
            Outside corridor (&gt;5 km away) — showing nearest North-to-Central
            Bengaluru anchor stops; select any stop manually to plan.
          </span>
        </div>
      )}

      <StopGroupSection
        title="Boarding Stops Near Origin"
        subtitle={
          userLocation
            ? 'Ranked by 1.35x urban walking distance from your GPS location. Tap any stop to adjust.'
            : 'Ranked by 1.35x walking distance around your selected boarding stop.'
        }
        items={originNearby}
        selectedStopId={selectedOriginStopId}
        onSelectStop={onSelectOriginStop}
      />

      {destinationNearby.length > 0 && (
        <StopGroupSection
          title="Destination & Nearby Alighting Stops"
          subtitle="Verify your target stop facilities and connecting BMTC/Metro services."
          items={destinationNearby}
          selectedStopId={selectedDestinationStopId}
          onSelectStop={onSelectDestinationStop}
        />
      )}

      {/* Navigation Actions */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onBackToSearch}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/92 px-4 py-2.5 text-[16px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Edit Stops</span>
        </button>

        <button
          type="button"
          onClick={onContinueToRoutes}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-[16px] font-semibold text-white shadow-sm transition-colors hover:bg-[#0d655e] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        >
          <span>View Route Options</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
