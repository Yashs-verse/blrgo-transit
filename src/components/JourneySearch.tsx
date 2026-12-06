'use client';

import {
  ArrowRight,
  ArrowUpDown,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type {
  CorridorPreset,
  LatLngPoint,
  RouteFilterMode,
  Stop,
} from '@/types/transit';

export type GpsDetectionStatus =
  | 'idle'
  | 'detecting'
  | 'ready'
  | 'error'
  | 'outside_corridor';

export interface JourneySearchProps {
  stops: Stop[];
  presets: CorridorPreset[];
  originStopId: string | null;
  destinationStopId: string | null;
  userLocation: LatLngPoint | null;
  filter: RouteFilterMode;
  gpsStatus: GpsDetectionStatus;
  gpsMessage: string | null;
  focusOriginNonce: number;
  onSelectOrigin: (stopId: string | null) => void;
  onSelectDestination: (stopId: string | null) => void;
  onSwap: () => void;
  onSelectPreset: (preset: CorridorPreset) => void;
  onChangeFilter: (filter: RouteFilterMode) => void;
  onRequestLocation: () => void;
  onSubmitSearch: () => void;
}

const FILTER_OPTIONS: { value: RouteFilterMode; label: string; hint: string }[] = [
  { value: 'cheapest', label: 'Cheapest', hint: 'Lowest total ₹ fare' },
  { value: 'balanced', label: 'Balanced', hint: 'Best cost & time' },
  { value: 'fewest_transfers', label: 'Fewest Transfers', hint: 'Direct rides first' },
];

function matchesStopQuery(stop: Stop, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  if (stop.name.toLowerCase().includes(normalized)) return true;
  if (stop.area.toLowerCase().includes(normalized)) return true;
  if (stop.landmark.toLowerCase().includes(normalized)) return true;
  return stop.aliases.some((alias) => alias.toLowerCase().includes(normalized));
}

interface StopAutocompleteFieldProps {
  label: string;
  placeholder: string;
  stops: Stop[];
  selectedStopId: string | null;
  excludedStopId: string | null;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onSelectStop: (stopId: string | null) => void;
}

function StopAutocompleteField({
  label,
  placeholder,
  stops,
  selectedStopId,
  excludedStopId,
  inputRef,
  onSelectStop,
}: StopAutocompleteFieldProps) {
  const fieldId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedStop = useMemo(
    () => stops.find((stop) => stop.id === selectedStopId) ?? null,
    [stops, selectedStopId],
  );

  const [draftQuery, setDraftQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const query = isEditing ? draftQuery : (selectedStop?.name ?? '');

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setIsEditing(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredStops = useMemo(() => {
    const searchText = isEditing ? draftQuery : '';
    return stops.filter((stop) => {
      if (stop.id === excludedStopId && searchText.trim().length > 0) {
        return matchesStopQuery(stop, searchText);
      }
      return matchesStopQuery(stop, searchText);
    });
  }, [stops, excludedStopId, isEditing, draftQuery]);

  const handleChooseStop = (stop: Stop) => {
    onSelectStop(stop.id);
    setDraftQuery(stop.name);
    setIsEditing(false);
    setIsOpen(false);
  };

  const handleClear = () => {
    setDraftQuery('');
    setIsEditing(true);
    onSelectStop(null);
    setIsOpen(true);
  };

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={fieldId}
        className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-600"
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={fieldId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setDraftQuery(selectedStop?.name ?? '');
            setIsEditing(true);
            setIsOpen(true);
          }}
          onChange={(event) => {
            const nextValue = event.target.value;
            setDraftQuery(nextValue);
            setIsEditing(true);
            setIsOpen(true);
            if (!nextValue.trim()) {
              onSelectStop(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsOpen(false);
              setIsEditing(false);
            } else if (event.key === 'Enter' && isOpen && filteredStops.length > 0) {
              event.preventDefault();
              handleChooseStop(filteredStops[0]);
            }
          }}
          className="min-h-[44px] w-full rounded-xl border border-slate-200/80 bg-white/92 py-2.5 pr-10 pl-10 text-[16px] font-normal leading-[1.5] text-slate-900 shadow-sm placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="absolute right-1.5 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {selectedStop && !isOpen && (
        <p className="mt-1.5 flex items-start gap-1.5 text-[12px] font-normal leading-[1.35] text-slate-600 break-words">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
          <span>
            <span className="font-semibold text-slate-700">{selectedStop.area}</span>
            {' · '}
            {selectedStop.landmark}
          </span>
        </p>
      )}

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-md"
        >
          {filteredStops.length === 0 ? (
            <div className="px-3 py-3 text-[16px] font-normal leading-[1.5] text-slate-600">
              No matching corridor stop — try area names like Yelahanka, Hebbal, or Majestic
            </div>
          ) : (
            filteredStops.map((stop) => {
              const isSelected = stop.id === selectedStopId;
              const isOtherEndpoint = stop.id === excludedStopId;
              return (
                <button
                  key={stop.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleChooseStop(stop)}
                  className={cn(
                    'flex w-full flex-col items-start rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                    isSelected
                      ? 'bg-teal-50 text-slate-900'
                      : 'hover:bg-slate-100/80 text-slate-900',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-[16px] font-semibold leading-[1.35] text-slate-900 break-words">
                      {stop.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">
                      {stop.is_metro_interchange ? 'Metro Hub' : stop.area}
                    </span>
                  </div>
                  <span className="mt-0.5 text-[12px] font-normal leading-[1.35] text-slate-600 break-words">
                    {stop.landmark}
                    {isOtherEndpoint ? ' (currently set as other endpoint)' : ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function JourneySearch({
  stops,
  presets,
  originStopId,
  destinationStopId,
  userLocation,
  filter,
  gpsStatus,
  gpsMessage,
  focusOriginNonce,
  onSelectOrigin,
  onSelectDestination,
  onSwap,
  onSelectPreset,
  onChangeFilter,
  onRequestLocation,
  onSubmitSearch,
}: JourneySearchProps) {
  const originInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusOriginNonce > 0) {
      originInputRef.current?.focus();
    }
  }, [focusOriginNonce]);

  const sameEndpoint =
    Boolean(originStopId) &&
    Boolean(destinationStopId) &&
    originStopId === destinationStopId;

  const canSubmit = Boolean(originStopId && destinationStopId && !sameEndpoint);

  return (
    <div className="space-y-6">
      {/* Quick-Pick Corridor Presets */}
      <section aria-labelledby="quick-pick-heading" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="quick-pick-heading"
            className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-600"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            Quick-Pick Bengaluru Corridors
          </h2>
          <span className="text-[12px] font-normal text-slate-500">1-tap demo</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const isActive =
              originStopId === preset.origin_stop_id &&
              destinationStopId === preset.destination_stop_id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={cn(
                  'min-h-[44px] rounded-xl border px-3 py-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                  isActive
                    ? 'border-[#0F766E] bg-teal-50/90 text-slate-900 ring-1 ring-[#0F766E]'
                    : 'border-slate-200/80 bg-white/92 text-slate-800 shadow-sm hover:border-slate-300 hover:bg-white',
                )}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold leading-[1.35]">
                  <span>{preset.label}</span>
                  {preset.tag && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[12px] font-semibold text-slate-600">
                      {preset.tag}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Search Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/92 p-4 shadow-sm space-y-4">
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold leading-[1.2] text-slate-900">
            Where are you heading across Bengaluru?
          </h1>
          <p className="text-[16px] font-normal leading-[1.5] text-slate-600">
            Search an origin and destination stop, tap &quot;Use My Location&quot;, or
            pick a quick-pick corridor route above to view BMTC bus and Namma Metro
            options.
          </p>
        </div>

        {/* GPS Location Action */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={gpsStatus === 'detecting'}
            aria-busy={gpsStatus === 'detecting'}
            onClick={onRequestLocation}
            className={cn(
              'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-[16px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
              gpsStatus === 'detecting'
                ? 'cursor-wait border-slate-200 bg-slate-100 text-slate-500'
                : 'border-slate-200/80 bg-slate-50 text-slate-800 hover:bg-slate-100',
            )}
          >
            <LocateFixed
              className={cn(
                'h-4 w-4 shrink-0',
                gpsStatus === 'detecting' ? 'animate-spin text-[#0F766E]' : 'text-[#0F766E]',
              )}
              aria-hidden="true"
            />
            <span>{gpsStatus === 'detecting' ? 'Detecting GPS...' : 'Use My Location'}</span>
          </button>

          {gpsStatus === 'error' && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3 text-[16px] font-normal leading-[1.5] text-slate-800"
            >
              <TriangleAlert
                className="mt-1 h-4 w-4 shrink-0 text-[#DC2626]"
                aria-hidden="true"
              />
              <span>
                Location unavailable — enable browser location permissions or search your
                nearest Bengaluru stop manually above.
              </span>
            </div>
          )}

          {gpsStatus === 'outside_corridor' && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FFFBEB] p-3 text-[16px] font-normal leading-[1.5] text-slate-800"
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

          {gpsStatus === 'ready' && gpsMessage && userLocation && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-teal-200/80 bg-teal-50/70 p-2.5 text-[12px] font-semibold leading-[1.35] text-[#0F766E]"
            >
              <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="break-words">{gpsMessage}</span>
            </div>
          )}
        </div>

        {/* Origin & Destination Inputs with One-Tap Swap */}
        <div className="space-y-3">
          <StopAutocompleteField
            label="Origin Stop"
            placeholder="e.g. SVIT Gate, Yelahanka, Hebbal..."
            stops={stops}
            selectedStopId={originStopId}
            excludedStopId={destinationStopId}
            inputRef={originInputRef}
            onSelectStop={onSelectOrigin}
          />

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onSwap}
              aria-label="Swap origin and destination"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 text-[12px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
            >
              <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              <span>Swap</span>
            </button>
          </div>

          <StopAutocompleteField
            label="Destination Stop"
            placeholder="e.g. Majestic, MG Road, Indiranagar..."
            stops={stops}
            selectedStopId={destinationStopId}
            excludedStopId={originStopId}
            onSelectStop={onSelectDestination}
          />
        </div>

        {sameEndpoint && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-[12px] font-semibold text-[#DC2626]"
          >
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Origin and destination must be different stops.</span>
          </p>
        )}

        {/* 3-Way Priority Filter */}
        <div className="space-y-2">
          <span className="block text-[12px] font-semibold uppercase tracking-wide text-slate-600">
            Route Priority
          </span>
          <div
            role="radiogroup"
            aria-label="Route priority filter"
            className="grid grid-cols-3 gap-2"
          >
            {FILTER_OPTIONS.map((item) => {
              const active = filter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeFilter(item.value)}
                  className={cn(
                    'flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                    active
                      ? 'border-[#0F766E] bg-teal-50/90 text-[#0F766E] ring-1 ring-[#0F766E]'
                      : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50',
                  )}
                >
                  <span className="text-[12px] font-semibold leading-[1.35]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmitSearch}
          className={cn(
            'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[16px] font-semibold text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
            canSubmit
              ? 'bg-[#0F766E] hover:bg-[#0d655e]'
              : 'cursor-not-allowed bg-slate-300 text-slate-500',
          )}
        >
          <span>Find Transit Routes</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
