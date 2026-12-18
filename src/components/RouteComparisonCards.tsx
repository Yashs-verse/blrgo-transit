'use client';

import {
  Bus,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Footprints,
  Leaf,
  Navigation,
  RefreshCw,
  Share2,
  ShieldAlert,
  TrainFront,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { trackMonetizationEventClient } from '@/lib/monetize';
import {
  buildCommuterAppLinks,
  formatRideRouteSummary,
} from '@/lib/rideLinks';
import { SponsoredCommuterCard } from './SponsoredCommuterCard';
import type {
  JourneyLeg,
  JourneyOption,
  JourneySearchResult,
  LatLngPoint,
  RouteFilterMode,
} from '@/types/transit';

export interface RouteComparisonCardsProps {
  searchResult: JourneySearchResult | null;
  filter: RouteFilterMode;
  selectedOptionId: string | null;
  isLoading: boolean;
  errorMessage: string | null;
  departureTimeLabel?: string | null;
  departureMins?: number | null;
  dataSource?: 'google_live' | 'gtfs_schedule' | null;
  originPoint?: LatLngPoint | null;
  destinationPoint?: LatLngPoint | null;
  originLabel?: string | null;
  destinationLabel?: string | null;
  onRetry: () => void;
  onChangeFilter: (filter: RouteFilterMode) => void;
  onSelectOption: (option: JourneyOption) => void;
}

const FILTER_TABS: { value: RouteFilterMode; label: string }[] = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'cheapest', label: 'Cheapest' },
  { value: 'fewest_transfers', label: 'Fewest Changes' },
];

function getLegBadgeStyle(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return 'bg-blue-50 text-blue-700 border-blue-200/90';
  }
  if (leg.mode === 'metro') {
    if (leg.serviceTier === 'metro_purple' || leg.colorHex.toLowerCase() === '#7c3aed') {
      return 'bg-purple-50 text-purple-700 border-purple-200/90';
    }
    if (leg.serviceTier === 'metro_yellow' || leg.colorHex.toLowerCase() === '#ca8a04') {
      return 'bg-amber-50 text-amber-800 border-amber-300/90';
    }
    if (leg.serviceTier === 'metro_pink' || leg.colorHex.toLowerCase() === '#db2777') {
      return 'bg-pink-50 text-pink-700 border-pink-200/90';
    }
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/90';
  }
  if (leg.mode === 'connector') {
    return 'bg-orange-50 text-orange-700 border-orange-200/90';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200/80';
}

function getLegBadgeText(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return leg.routeCode ?? 'Bus';
  }
  if (leg.mode === 'metro') {
    if (leg.routeCode === 'GREEN-LINE' || leg.serviceTier === 'metro_green') {
      return 'Green';
    }
    if (leg.routeCode === 'PURPLE-LINE' || leg.serviceTier === 'metro_purple') {
      return 'Purple';
    }
    if (leg.routeCode === 'YELLOW-LINE' || leg.serviceTier === 'metro_yellow') {
      return 'Yellow';
    }
    if (leg.routeCode === 'PINK-LINE' || leg.serviceTier === 'metro_pink') {
      return 'Pink';
    }
    return leg.routeCode ?? 'Metro';
  }
  if (leg.mode === 'connector') {
    if (leg.providerName?.toLowerCase().includes('auto')) {
      return `Auto ${leg.durationMins}m`;
    }
    const provider = leg.providerName?.split(' ')[0] ?? 'Ride';
    return `${provider} ${leg.durationMins}m`;
  }
  return `Walk ${leg.durationMins}m`;
}

function getTransferBadge(option: JourneyOption): {
  label: string;
  classes: string;
} {
  if (option.tier === 'direct') {
    return {
      label: 'Direct',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    };
  }
  if (option.tier === 'transfer_1') {
    return {
      label: '1 Change',
      classes: 'bg-slate-100 text-slate-700 border-slate-200/80',
    };
  }
  if (option.tier === 'transfer_2') {
    return {
      label: '2 Changes',
      classes: 'bg-slate-100 text-slate-700 border-slate-200/80',
    };
  }
  if (option.tier === 'smart_hybrid') {
    return {
      label: 'Smart Hybrid',
      classes: 'bg-orange-50 text-orange-700 border-orange-200/80',
    };
  }
  return {
    label: 'Fair-Fare Estimate',
    classes: 'bg-amber-50 text-amber-800 border-amber-200/80',
  };
}

function RouteCardSkeleton() {
  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white/80 p-3.5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-5 w-16 rounded-md bg-slate-200/80" />
          <div className="h-5 w-16 rounded-full bg-slate-100" />
        </div>
        <div className="h-5 w-12 rounded-md bg-slate-200/80" />
      </div>
      <div className="flex items-center gap-1.5">
        <div className="h-6 w-14 rounded-lg bg-slate-100" />
        <div className="h-6 w-16 rounded-lg bg-blue-100/70" />
        <div className="h-6 w-14 rounded-lg bg-emerald-100/70" />
      </div>
    </div>
  );
}

function CuteBusLoader() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-white/95 px-3.5 py-2.5 shadow-xs">
      <div className="relative flex w-14 shrink-0 flex-col items-center">
        <span className="blrgo-bus-bob inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-200/80">
          <Bus className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span
          aria-hidden="true"
          className="blrgo-road-scroll mt-1 h-0.5 w-full rounded-full"
        />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-800">
          Checking BMTC &amp; Metro routes…
        </p>
        <p className="text-[11px] text-slate-500">
          Matching live departures and fares
        </p>
      </div>
    </div>
  );
}

interface RouteOptionCardProps {
  option: JourneyOption;
  index?: number;
  isSelected: boolean;
  dataSource?: 'google_live' | 'gtfs_schedule' | null;
  onSelect: (option: JourneyOption) => void;
}

function RouteOptionCard({
  option,
  index = 0,
  isSelected,
  dataSource,
  onSelect,
}: RouteOptionCardProps) {
  const badge = getTransferBadge(option);
  const walkMinsTotal = option.legs
    .filter((l) => l.mode === 'walk')
    .reduce((sum, l) => sum + l.durationMins, 0);
  const rideMinsTotal = Math.max(0, option.totalDurationMins - walkMinsTotal);
  const transitKm = option.legs
    .filter((l) => l.mode === 'bus' || l.mode === 'metro')
    .reduce((sum, l) => sum + l.distanceKm, 0);
  const co2SavedKg =
    option.tier !== 'fallback' && transitKm > 0
      ? Math.max(0.2, Number((transitKm * 0.11).toFixed(1)))
      : 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(option)}
      aria-pressed={isSelected}
      style={{ animationDelay: `${Math.min(index * 50, 350)}ms` }}
      className={cn(
        'blrgo-route-card group w-full rounded-xl border bg-white/95 p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.995] focus-visible:outline-2 focus-visible:outline-slate-900',
        isSelected
          ? 'border-slate-900 ring-1 ring-slate-900 shadow-sm'
          : 'border-slate-200/85 hover:border-slate-300',
      )}
    >
      {/* Top Row: Bold duration + transfer badge on left, bold fare on right */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[16px] font-bold tracking-tight text-slate-900 tabular-nums">
            {option.totalDurationMins} min
          </span>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight',
              badge.classes,
            )}
          >
            {badge.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {option.savingsVsCabInr > 0 && option.tier !== 'fallback' && (
            <span className="blrgo-savings-badge hidden rounded-md bg-emerald-50/90 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums sm:inline-block">
              Save ₹{option.savingsVsCabInr}
            </span>
          )}
          <span className="text-[16px] font-bold tracking-tight text-slate-900 tabular-nums">
            ₹{option.totalFareInr}
          </span>
        </div>
      </div>

      {/* Middle Row: Visual horizontal mode chain */}
      <div
        aria-label="Transit mode chain"
        className="mt-2.5 flex flex-wrap items-center gap-1"
      >
        {option.legs.map((leg, index) => (
          <span
            key={`${option.id}-leg-${index}`}
            className="inline-flex items-center gap-1"
          >
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight tabular-nums',
                getLegBadgeStyle(leg),
              )}
            >
              {leg.mode === 'bus' && (
                <Bus className="blrgo-active-bus h-3 w-3" aria-hidden="true" />
              )}
              {leg.mode === 'metro' && (
                <TrainFront className="blrgo-active-bus h-3 w-3" aria-hidden="true" />
              )}
              {leg.mode === 'walk' && (
                <Footprints className="h-3 w-3" aria-hidden="true" />
              )}
              {leg.mode === 'connector' && (
                <Navigation className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{getLegBadgeText(leg)}</span>
            </span>

            {index < option.legs.length - 1 && (
              <ChevronRight
                className="h-3 w-3 shrink-0 text-slate-400"
                aria-hidden="true"
              />
            )}
          </span>
        ))}
      </div>

      {/* Schedule Timing Row (GTFS Timetable) */}
      {(option.departAtLabel || option.arriveAtLabel) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] tabular-nums">
          {option.serviceStatus === 'after_hours' ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              After hours · Next at {option.departAtLabel}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <Clock className="h-3 w-3 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>
                Departs {option.departAtLabel}
                {typeof option.nextDepartureInMins === 'number' &&
                option.nextDepartureInMins > 0 &&
                option.tier !== 'fallback'
                  ? ` (in ${option.nextDepartureInMins}m)`
                  : ''}
              </span>
              {option.arriveAtLabel && (
                <span className="text-slate-400">→ {option.arriveAtLabel}</span>
              )}
            </span>
          )}

          {option.serviceStatus === 'last_bus' ? (
            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              Last trips today
            </span>
          ) : (
            <span
              className={cn(
                'text-[10px] font-medium',
                dataSource === 'google_live' && option.tier !== 'fallback'
                  ? 'text-emerald-700 font-semibold'
                  : 'text-slate-400',
              )}
            >
              {dataSource === 'google_live' && option.tier !== 'fallback'
                ? 'Live Transit'
                : 'GTFS Schedule'}
            </span>
          )}
        </div>
      )}

      {/* Optional compact context line + ride/walk split + CO2 savings */}
      {option.connectorReason ? (
        <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-orange-700">
          {option.connectorReason}
        </p>
      ) : (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="truncate">{option.title}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {walkMinsTotal >= 4 && rideMinsTotal > 0 && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
                Ride {rideMinsTotal}m · Walk {walkMinsTotal}m
              </span>
            )}
            {co2SavedKg > 0 && (
              <span
                title="Estimated CO2 saved vs solo car/cab"
                className="hidden items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums sm:inline-flex"
              >
                <Leaf className="blrgo-leaf-icon h-2.5 w-2.5" aria-hidden="true" />
                {co2SavedKg} kg CO₂
              </span>
            )}
            <span className="font-medium text-slate-400">
              {option.tier === 'fallback'
                ? 'RTA / Ride Est.'
                : option.legs.some((l) => l.mode === 'metro') &&
                    !option.legs.some((l) => l.mode === 'bus')
                  ? 'BMRCL Slab'
                  : 'BMTC Stage Fare'}
            </span>
          </div>
        </div>
      )}
    </button>
  );
}

export function RouteComparisonCards({
  searchResult,
  filter,
  selectedOptionId,
  isLoading,
  errorMessage,
  departureTimeLabel,
  departureMins,
  dataSource,
  originPoint,
  destinationPoint,
  originLabel,
  destinationLabel,
  onRetry,
  onChangeFilter,
  onSelectOption,
}: RouteComparisonCardsProps) {
  const [copiedRoute, setCopiedRoute] = useState(false);
  const primaryOptions = searchResult?.primaryOptions ?? [];
  const fallbackOptions = searchResult?.fallbackOptions ?? [];

  const publicTransitOptions = primaryOptions.filter(
    (opt) =>
      opt.tier === 'direct' ||
      opt.tier === 'transfer_1' ||
      opt.tier === 'transfer_2',
  );
  const hybridOptions = primaryOptions.filter((opt) => opt.tier === 'smart_hybrid');
  const hasAlternatives = hybridOptions.length > 0 || fallbackOptions.length > 0;

  const linkOrigin: LatLngPoint | null =
    originPoint ??
    (searchResult?.originStop
      ? { lat: searchResult.originStop.lat, lng: searchResult.originStop.lng }
      : null);
  const linkDest: LatLngPoint | null =
    destinationPoint ??
    (searchResult?.destinationStop
      ? { lat: searchResult.destinationStop.lat, lng: searchResult.destinationStop.lng }
      : null);
  const appLinks =
    linkOrigin && linkDest
      ? buildCommuterAppLinks({
          from: linkOrigin,
          to: linkDest,
          fromLabel: originLabel ?? searchResult?.originStop?.name,
          toLabel: destinationLabel ?? searchResult?.destinationStop?.name,
          mapsMode: 'transit',
        })
      : [];

  const isPeakHour =
    typeof departureMins === 'number' &&
    ((departureMins >= 510 && departureMins <= 660) ||
      (departureMins >= 1050 && departureMins <= 1260));

  return (
    <div className="space-y-3">
      {/* Inline Segmented 3-Way Filter */}
      <div
        role="tablist"
        aria-label="Sort routes"
        className="relative grid grid-cols-3 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
      >
        <span
          aria-hidden="true"
          className="blrgo-sliding-pill pointer-events-none absolute top-1 bottom-1 left-1 z-0 w-[calc((100%-0.5rem)/3)] rounded-lg bg-white shadow-xs"
          style={{
            transform: `translateX(${Math.max(0, FILTER_TABS.findIndex((t) => t.value === filter)) * 100}%)`,
          }}
        />
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeFilter(tab.value)}
              className={cn(
                'relative z-10 rounded-lg px-2 py-1.5 text-[12px] font-semibold tracking-tight transition-colors active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-slate-900',
                active
                  ? 'text-slate-900'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Loading Skeletons */}
      {isLoading && (
        <div className="space-y-2.5" aria-busy="true" aria-label="Finding routes">
          <CuteBusLoader />
          <RouteCardSkeleton />
          <RouteCardSkeleton />
          <RouteCardSkeleton />
        </div>
      )}

      {/* Non-blocking Error State */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <span className="min-w-0 flex-1">{errorMessage}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 shadow-xs ring-1 ring-rose-200 hover:bg-rose-50"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* Empty Public Transit State */}
      {!isLoading && !errorMessage && searchResult && primaryOptions.length === 0 && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>No bus or metro match found</span>
          </div>
          <p className="mt-1 text-[11px] text-amber-800">
            See fair-fare meter auto and ride options below.
          </p>
        </div>
      )}

      {/* Schedule Header Note + Peak Hour Traffic Buffer */}
      {!isLoading && departureTimeLabel && searchResult && (
        <div className="space-y-1">
          <div className="flex items-center justify-between px-0.5 text-[11px] font-medium text-slate-500">
            <span>Showing routes from {departureTimeLabel} IST</span>
            <span
              className={cn(
                'text-[10px] font-semibold',
                dataSource === 'google_live' ? 'text-emerald-700' : 'text-slate-400',
              )}
            >
              {dataSource === 'google_live' ? 'Live Google Transit' : 'BMTC / Metro GTFS'}
            </span>
          </div>
          {isPeakHour && (
            <p className="rounded-lg border border-amber-200/70 bg-amber-50/70 px-2.5 py-1 text-[10px] font-medium text-amber-800">
              Bengaluru peak hours · Allow +5–10 min buffer for ORR/road traffic
            </p>
          )}
        </div>
      )}

      {/* Primary Public Transport Options (Always Ranked First) */}
      {!isLoading && publicTransitOptions.length > 0 && (
        <section aria-label="Public transit routes" className="space-y-2">
          {publicTransitOptions.map((option, idx) => (
            <RouteOptionCard
              key={option.id}
              option={option}
              index={idx}
              isSelected={option.id === selectedOptionId}
              dataSource={dataSource}
              onSelect={onSelectOption}
            />
          ))}
        </section>
      )}

      {/* Subtle Divider + Smart Hybrid / Fair-Fare Fallback */}
      {!isLoading && hasAlternatives && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2">
            <div className="h-px flex-1 bg-slate-200/80" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {hybridOptions.length > 0
                ? 'Connectors & Fallbacks'
                : 'Fair-Fare Fallbacks'}
            </span>
            <div className="h-px flex-1 bg-slate-200/80" />
          </div>

          {hybridOptions.map((option, idx) => (
            <RouteOptionCard
              key={option.id}
              option={option}
              index={publicTransitOptions.length + idx}
              isSelected={option.id === selectedOptionId}
              onSelect={onSelectOption}
            />
          ))}

          {fallbackOptions.length > 0 && (
            <details
              open={primaryOptions.length === 0}
              className="group rounded-xl border border-slate-200/80 bg-slate-50/70"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900">
                <span>Auto &amp; cab fair-fare estimates</span>
                <ChevronDown
                  className="h-3.5 w-3.5 text-slate-400 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>

              <div className="space-y-2 border-t border-slate-200/70 p-2.5">
                {fallbackOptions.map((option, idx) => (
                  <RouteOptionCard
                    key={option.id}
                    option={option}
                    index={idx}
                    isSelected={option.id === selectedOptionId}
                    onSelect={onSelectOption}
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Direct Commuter App Redirects (Uber, Ola, Live Ride & Transit, Namma Yatri, Rapido) */}
      {!isLoading && appLinks.length > 0 && linkOrigin && linkDest && (
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-tight text-slate-700">
              Book or open direct pickup → drop
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const summary = formatRideRouteSummary({
                    fromLabel: originLabel ?? searchResult?.originStop?.name,
                    toLabel: destinationLabel ?? searchResult?.destinationStop?.name,
                    from: linkOrigin,
                    to: linkDest,
                  });
                  void navigator.clipboard?.writeText(summary);
                  setCopiedRoute(true);
                  setTimeout(() => setCopiedRoute(false), 1800);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
              >
                {copiedRoute ? (
                  <Check className="h-2.5 w-2.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                <span>{copiedRoute ? 'Copied' : 'Copy Route'}</span>
              </button>

              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    const topOpt = primaryOptions[0] ?? fallbackOptions[0];
                    const shareText = topOpt
                      ? `BLRGo: ${topOpt.title} (${topOpt.totalDurationMins} min, ₹${topOpt.totalFareInr})${topOpt.departAtLabel ? ` · Departs ${topOpt.departAtLabel}` : ''}`
                      : formatRideRouteSummary({
                          fromLabel: originLabel ?? searchResult?.originStop?.name,
                          toLabel: destinationLabel ?? searchResult?.destinationStop?.name,
                          from: linkOrigin,
                          to: linkDest,
                        });
                    void navigator.share({ title: 'BLRGo Route', text: shareText }).catch(() => {});
                  }}
                  aria-label="Share route"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  <Share2 className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Share</span>
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {appLinks.map((app) => (
              <a
                key={app.id}
                href={app.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackMonetizationEventClient({
                    eventType: 'click',
                    provider: app.id,
                    placement: 'route_comparison',
                    originLabel: originLabel ?? searchResult?.originStop?.name ?? 'Origin',
                    destinationLabel:
                      destinationLabel ?? searchResult?.destinationStop?.name ?? 'Destination',
                    estimatedFareInr: primaryOptions[0]?.directCabFareInr,
                  })
                }
                title={
                  app.prefillsRoute
                    ? `${app.name}: Opens directly with your pickup & destination filled`
                    : `${app.name}: Opens app/site (use Copy Route if needed)`
                }
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  app.accentClass,
                )}
              >
                <span>{app.name}</span>
                {app.prefillsRoute && (
                  <span className="rounded bg-black/10 px-1 py-px text-[9px] font-bold">
                    Direct
                  </span>
                )}
                <ExternalLink className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Non-intrusive Sponsored Local Mobility Card / AdSense Slot */}
      {!isLoading && searchResult && (
        <SponsoredCommuterCard
          originLabel={originLabel ?? searchResult?.originStop?.name}
          destinationLabel={destinationLabel ?? searchResult?.destinationStop?.name}
          departureMins={departureMins}
          uberHref={appLinks.find((a) => a.id === 'uber')?.href}
          olaHref={appLinks.find((a) => a.id === 'ola')?.href}
        />
      )}
    </div>
  );
}
