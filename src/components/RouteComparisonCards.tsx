'use client';

import {
  ArrowLeft,
  ArrowRight,
  Bus,
  CheckCircle2,
  ChevronDown,
  Clock,
  Footprints,
  IndianRupee,
  Navigation,
  ShieldAlert,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { estimateRtaAutoMeterFareInr } from '@/lib/geo';
import type {
  JourneyLeg,
  JourneyOption,
  JourneySearchResult,
  RouteFilterMode,
} from '@/types/transit';

export interface RouteComparisonCardsProps {
  searchResult: JourneySearchResult | null;
  filter: RouteFilterMode;
  selectedOptionId: string | null;
  onChangeFilter: (filter: RouteFilterMode) => void;
  onSelectOption: (option: JourneyOption) => void;
  onStartCoPilot: () => void;
  onBackToStops: () => void;
}

const FILTER_TABS: { value: RouteFilterMode; label: string }[] = [
  { value: 'cheapest', label: 'Cheapest' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'fewest_transfers', label: 'Fewest Transfers' },
];

function getLegBadgeClasses(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return 'bg-[#EFF6FF] text-[#1D4ED8] border-blue-200/80';
  }
  if (leg.mode === 'metro') {
    if (leg.serviceTier === 'metro_purple') {
      return 'bg-[#F5F3FF] text-[#6D28D9] border-purple-200/80';
    }
    return 'bg-[#F0FDF4] text-[#15803D] border-green-200/80';
  }
  if (leg.mode === 'connector') {
    return 'bg-[#FFFBEB] text-[#B45309] border-amber-200/80';
  }
  return 'bg-[#F1F5F9] text-[#334155] border-slate-200/80';
}

function getLegChipLabel(leg: JourneyLeg): string {
  if (leg.mode === 'bus') {
    return `BMTC ${leg.routeCode ?? ''}`.trim();
  }
  if (leg.mode === 'metro') {
    return leg.routeCode ?? 'Metro';
  }
  if (leg.mode === 'connector') {
    return leg.providerName ?? 'Connector';
  }
  return `Walk ${leg.durationMins}m`;
}

function getTierBadge(option: JourneyOption, totalPrimary: number): {
  label: string;
  classes: string;
} {
  if (option.tier === 'smart_hybrid') {
    return {
      label: 'First/Last-Mile Connector',
      classes: 'bg-[#FFFBEB] text-[#B45309] border-amber-200/80',
    };
  }
  if (option.tier === 'direct') {
    return {
      label: totalPrimary === 1 ? 'Direct Public Transit' : 'Direct',
      classes: 'bg-teal-50 text-[#0F766E] border-teal-200/80',
    };
  }
  if (option.tier === 'transfer_1') {
    return {
      label: '1 Transfer',
      classes: 'bg-slate-100 text-slate-700 border-slate-200/80',
    };
  }
  return {
    label: 'Fair-Fare Fallback',
    classes: 'bg-[#FFFBEB] text-[#B45309] border-amber-200/80',
  };
}

interface OptionCardProps {
  option: JourneyOption;
  isSelected: boolean;
  totalPrimaryCount: number;
  onSelect: (option: JourneyOption) => void;
}

function OptionCard({
  option,
  isSelected,
  totalPrimaryCount,
  onSelect,
}: OptionCardProps) {
  const tierBadge = getTierBadge(option, totalPrimaryCount);

  return (
    <button
      type="button"
      onClick={() => onSelect(option)}
      aria-pressed={isSelected}
      className={cn(
        'w-full rounded-2xl border bg-white/92 p-4 text-left shadow-sm transition-all focus-visible:outline-2 focus-visible:outline-[#0F766E]',
        isSelected
          ? 'border-[#0F766E] ring-2 ring-[#0F766E]'
          : 'border-slate-200/80 hover:border-slate-300',
      )}
    >
      {/* Top row: tier badge + savings pill + selected indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-[12px] font-semibold leading-[1.35]',
              tierBadge.classes,
            )}
          >
            {tierBadge.label}
          </span>
          {option.savingsVsCabInr > 0 && option.tier !== 'fallback' && (
            <span className="rounded-full bg-[#F0FDF4] px-2.5 py-0.5 font-mono text-[12px] font-semibold leading-[1.35] text-[#15803D] tabular-nums">
              Saves ₹{option.savingsVsCabInr} vs cab
            </span>
          )}
        </div>

        {isSelected && (
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0F766E]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Selected
          </span>
        )}
      </div>

      {/* Title & Primary Metrics (₹ fare & duration) */}
      <div className="mt-2.5 flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 flex-1 text-[20px] font-semibold leading-[1.2] text-slate-900 break-words">
          {option.title}
        </h3>

        <div className="shrink-0 text-right">
          <div className="inline-flex items-center font-mono text-[28px] font-semibold leading-[1.2] text-slate-900 tabular-nums">
            <IndianRupee className="h-5 w-5" aria-hidden="true" />
            <span>{option.totalFareInr}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-end gap-1 font-mono text-[12px] font-semibold text-slate-600 tabular-nums">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{option.totalDurationMins} min</span>
          </div>
        </div>
      </div>

      {/* Wrapping Visual Mode Chain */}
      <div
        aria-label="Route mode chain"
        className="mt-3 flex flex-wrap items-center gap-1"
      >
        {option.legs.map((leg, index) => (
          <span key={`${option.id}-leg-${index}`} className="inline-flex items-center gap-1">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[12px] font-semibold leading-[1.35] tabular-nums',
                getLegBadgeClasses(leg),
              )}
            >
              {leg.mode === 'bus' && <Bus className="h-3 w-3" aria-hidden="true" />}
              {leg.mode === 'metro' && (
                <TrainFront className="h-3 w-3" aria-hidden="true" />
              )}
              {leg.mode === 'walk' && (
                <Footprints className="h-3 w-3" aria-hidden="true" />
              )}
              {leg.mode === 'connector' && (
                <Navigation className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{getLegChipLabel(leg)}</span>
            </span>
            {index < option.legs.length - 1 && (
              <ArrowRight
                className="h-3 w-3 shrink-0 text-slate-400"
                aria-hidden="true"
              />
            )}
          </span>
        ))}
      </div>

      {/* Smart Hybrid Connector Reason */}
      {option.connectorReason && (
        <p className="mt-2.5 rounded-xl bg-[#FFFBEB] px-3 py-2 text-[12px] font-semibold leading-[1.35] text-[#B45309] break-words">
          {option.connectorReason}
        </p>
      )}

      {/* Leg summary breakdown */}
      <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5">
        {option.legs.map((leg, idx) => (
          <div
            key={`${option.id}-summary-${idx}`}
            className="flex items-start justify-between gap-2 text-[12px] font-normal leading-[1.35] text-slate-600"
          >
            <span className="min-w-0 flex-1 break-words">
              {leg.fromName} → {leg.toName}
            </span>
            <span className="shrink-0 font-mono font-semibold text-slate-700 tabular-nums">
              {leg.durationMins}m · ₹{leg.fareInr}
            </span>
          </div>
        ))}
      </div>
    </button>
  );
}

export function RouteComparisonCards({
  searchResult,
  filter,
  selectedOptionId,
  onChangeFilter,
  onSelectOption,
  onStartCoPilot,
  onBackToStops,
}: RouteComparisonCardsProps) {
  const primaryOptions = searchResult?.primaryOptions ?? [];
  const fallbackOptions = searchResult?.fallbackOptions ?? [];

  const heroOptions = primaryOptions.filter(
    (opt) => opt.tier === 'direct' || opt.tier === 'transfer_1',
  );
  const hybridOptions = primaryOptions.filter((opt) => opt.tier === 'smart_hybrid');
  const tier1To3Count = primaryOptions.length;

  const fallbackDistanceKm =
    fallbackOptions[0]?.legs[0]?.distanceKm ??
    primaryOptions[0]?.legs.reduce((sum, leg) => sum + leg.distanceKm, 0) ??
    0;
  const rtaBaselineInr =
    fallbackDistanceKm > 0 ? estimateRtaAutoMeterFareInr(fallbackDistanceKm) : 36;

  return (
    <div className="space-y-6">
      {/* Header & Route Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold leading-[1.2] text-slate-900">
            {searchResult?.originStop?.name ?? 'Origin'} →{' '}
            {searchResult?.destinationStop?.name ?? 'Destination'}
          </h2>
          <p className="mt-1 text-[16px] font-normal leading-[1.5] text-slate-600">
            BMTC Bus and Namma Metro routes ranked first for affordability and clarity.
          </p>
        </div>

        <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-[12px] font-semibold text-slate-700 tabular-nums">
          {tier1To3Count === 1
            ? '1 Route Found'
            : `${tier1To3Count} Transit Option${tier1To3Count === 1 ? '' : 's'}`}
        </span>
      </div>

      {/* Priority Filter Tabs */}
      <div
        role="tablist"
        aria-label="Sort transit options by priority"
        className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-white/80 p-1.5 backdrop-blur-md"
      >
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
                'min-h-[44px] rounded-xl px-2 py-2 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                active
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100/80',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Zero Public Transit Results Empty State */}
      {tier1To3Count === 0 && (
        <section className="rounded-2xl border border-amber-200 bg-[#FFFBEB] p-4 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
            <h3 className="text-[20px] font-semibold leading-[1.2] text-slate-900">
              No direct corridor match found
            </h3>
          </div>
          <p className="text-[16px] font-normal leading-[1.5] text-slate-700">
            Check your selected stops or expand the Secondary Fair-Fare Fallback below to
            see Bengaluru RTA meter auto (₹36 base + ₹18/km) and cab estimates.
          </p>
        </section>
      )}

      {/* Tier 1 & Tier 2 Hero Public Transit Cards */}
      {heroOptions.length > 0 && (
        <section aria-label="Primary BMTC Bus and Namma Metro routes" className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            Primary Public Transit (BMTC &amp; Namma Metro)
          </h3>
          <div className="space-y-3">
            {heroOptions.map((option) => (
              <OptionCard
                key={option.id}
                option={option}
                isSelected={option.id === selectedOptionId}
                totalPrimaryCount={tier1To3Count}
                onSelect={onSelectOption}
              />
            ))}
          </div>
        </section>
      )}

      {/* Tier 3 Smart Hybrid Cards */}
      {hybridOptions.length > 0 && (
        <section aria-label="Smart Hybrid first and last mile routes" className="space-y-3">
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#B45309]">
            Smart Hybrid (Connector + Trunk Transit)
          </h3>
          <div className="space-y-3">
            {hybridOptions.map((option) => (
              <OptionCard
                key={option.id}
                option={option}
                isSelected={option.id === selectedOptionId}
                totalPrimaryCount={tier1To3Count}
                onSelect={onSelectOption}
              />
            ))}
          </div>
        </section>
      )}

      {/* Tier 4 Collapsed Secondary Fair-Fare Fallback Accordion */}
      {fallbackOptions.length > 0 && (
        <details
          open={tier1To3Count === 0}
          className="group rounded-2xl border border-slate-200/80 bg-white/92 p-4 shadow-sm"
        >
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-semibold leading-[1.35] text-slate-700 focus-visible:outline-2 focus-visible:outline-[#0F766E]">
            <span className="break-words">
              Secondary Fair-Fare Fallback — Bengaluru RTA Meter Auto (₹36 base + ₹18/km)
              &amp; Ride Estimates
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
            <p className="text-[12px] font-normal leading-[1.35] text-slate-600">
              Estimated Bengaluru RTA Auto Meter baseline for this corridor distance:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                ₹{rtaBaselineInr}
              </span>
              . Use only when public transit is unavailable or stops are unreachable.
            </p>

            <div className="space-y-3">
              {fallbackOptions.map((option) => (
                <OptionCard
                  key={option.id}
                  option={option}
                  isSelected={option.id === selectedOptionId}
                  totalPrimaryCount={tier1To3Count}
                  onSelect={onSelectOption}
                />
              ))}
            </div>
          </div>
        </details>
      )}

      {/* Primary Step Progression CTA */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onBackToStops}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/92 px-4 py-2.5 text-[16px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Nearby Stops</span>
        </button>

        <button
          type="button"
          disabled={!selectedOptionId}
          onClick={onStartCoPilot}
          className={cn(
            'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[16px] font-semibold text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
            selectedOptionId
              ? 'bg-[#0F766E] hover:bg-[#0d655e]'
              : 'cursor-not-allowed bg-slate-300 text-slate-500',
          )}
        >
          <span>Start Co-Pilot Guide</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
