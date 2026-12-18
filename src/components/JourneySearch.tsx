'use client';

import {
  ArrowRight,
  ArrowUpDown,
  Building2,
  Bus,
  Clock,
  GraduationCap,
  History,
  Hospital,
  Loader2,
  LocateFixed,
  MapPin,
  ShoppingBag,
  TrainFront,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { type GeocodePlaceResult, searchStopsAndPlaces } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import type { LatLngPoint, RouteFilterMode, Stop } from '@/types/transit';

export type GpsDetectionStatus =
  | 'idle'
  | 'detecting'
  | 'ready'
  | 'error'
  | 'outside_corridor';

export interface SelectedEndpoint {
  label: string;
  subtitle?: string;
  stopId?: string;
  point?: LatLngPoint;
}

export interface RecentTripItem {
  id: string;
  origin: SelectedEndpoint;
  destination: SelectedEndpoint;
}

export interface JourneySearchProps {
  stops: Stop[];
  origin: SelectedEndpoint | null;
  destination: SelectedEndpoint | null;
  userLocation: LatLngPoint | null;
  gpsStatus: GpsDetectionStatus;
  gpsMessage: string | null;
  focusOriginNonce: number;
  variant?: 'hero' | 'compact';
  filter?: RouteFilterMode;
  onChangeFilter?: (filter: RouteFilterMode) => void;
  departureTime?: string | null;
  onChangeDepartureTime?: (time: string | null) => void;
  recentTrips?: RecentTripItem[];
  onSelectRecentTrip?: (trip: RecentTripItem) => void;
  onSubmitSearch?: () => void;
  onRequestMapPick?: (role: 'origin' | 'destination') => void;
  onSelectOrigin: (endpoint: SelectedEndpoint | null) => void;
  onSelectDestination: (endpoint: SelectedEndpoint | null) => void;
  onSwap: () => void;
  onRequestLocation: () => void;
}

interface QuickDestinationChip {
  label: string;
  stopId: string;
  fallbackLatLng: LatLngPoint;
}

const QUICK_DESTINATIONS: QuickDestinationChip[] = [
  { label: 'Majestic', stopId: 'majestic-bus', fallbackLatLng: { lat: 12.9782, lng: 77.5722 } },
  { label: 'Indiranagar', stopId: 'indiranagar-metro', fallbackLatLng: { lat: 12.9786, lng: 77.6388 } },
  { label: 'Hebbal', stopId: 'hebbal', fallbackLatLng: { lat: 13.042, lng: 77.5914 } },
  { label: 'Manyata', stopId: 'manyata-tech-park', fallbackLatLng: { lat: 13.0448, lng: 77.6221 } },
  { label: 'Electronic City', stopId: 'bmtc-electronic-city', fallbackLatLng: { lat: 12.8452, lng: 77.6602 } },
  { label: 'Whitefield', stopId: 'metro-whitefield-kadugodi', fallbackLatLng: { lat: 12.9956, lng: 77.7576 } },
  { label: 'Koramangala', stopId: 'bmtc-water-tank-koramangala', fallbackLatLng: { lat: 12.9317, lng: 77.6248 } },
];

const HERO_FILTER_OPTIONS: { value: RouteFilterMode; label: string }[] = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'cheapest', label: 'Cheapest' },
  { value: 'fewest_transfers', label: 'Fewest Changes' },
];

function PlaceCategoryBadge({
  category,
  isSelected,
}: {
  category?: string;
  isSelected: boolean;
}) {
  const base = isSelected
    ? 'bg-white/15 text-white'
    : 'bg-slate-100 text-slate-600';

  if (category === 'Campus') {
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', base)}>
        <GraduationCap className="h-2.5 w-2.5" aria-hidden="true" />
        Campus
      </span>
    );
  }
  if (category === 'Office') {
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', base)}>
        <Building2 className="h-2.5 w-2.5" aria-hidden="true" />
        Office
      </span>
    );
  }
  if (category === 'Hospital') {
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', base)}>
        <Hospital className="h-2.5 w-2.5" aria-hidden="true" />
        Hospital
      </span>
    );
  }
  if (category === 'Mall') {
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', base)}>
        <ShoppingBag className="h-2.5 w-2.5" aria-hidden="true" />
        Mall
      </span>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', base)}>
      <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
      {category ?? 'Place'}
    </span>
  );
}

interface InlinePlaceInputProps {
  roleLabel: string;
  placeholder: string;
  localStops: Stop[];
  selected: SelectedEndpoint | null;
  excludedStopId?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  trailingAction?: React.ReactNode;
  onPickOnMap?: () => void;
  onSelectEndpoint: (endpoint: SelectedEndpoint | null) => void;
}

function InlinePlaceInput({
  roleLabel,
  placeholder,
  localStops,
  selected,
  excludedStopId,
  inputRef,
  trailingAction,
  onPickOnMap,
  onSelectEndpoint,
}: InlinePlaceInputProps) {
  const fieldId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchSeqRef = useRef(0);

  const [draftQuery, setDraftQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState<GeocodePlaceResult[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const query = isEditing ? draftQuery : (selected?.label ?? '');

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

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = (isEditing ? draftQuery : '').trim();

    const seq = ++searchSeqRef.current;
    const timer = setTimeout(() => {
      setIsSearching(true);
      searchStopsAndPlaces(trimmed)
        .then((results) => {
          if (seq === searchSeqRef.current) {
            setRemoteResults(results);
          }
        })
        .catch(() => {
          if (seq === searchSeqRef.current) {
            setRemoteResults(null);
          }
        })
        .finally(() => {
          if (seq === searchSeqRef.current) {
            setIsSearching(false);
          }
        });
    }, trimmed.length === 0 ? 0 : 150);

    return () => clearTimeout(timer);
  }, [isOpen, isEditing, draftQuery]);

  const localFallbackItems = useMemo<GeocodePlaceResult[]>(() => {
    const q = (isEditing ? draftQuery : '').trim().toLowerCase();
    const matched = localStops.filter((stop) => {
      if (!q) return stop.is_metro_interchange || stop.is_interchange;
      return (
        stop.name.toLowerCase().includes(q) ||
        stop.area.toLowerCase().includes(q)
      );
    });
    return matched.slice(0, 8).map((stop) => ({
      id: `stop-${stop.id}`,
      kind: 'stop',
      label: stop.name,
      subtitle: stop.area,
      lat: stop.lat,
      lng: stop.lng,
      stopId: stop.id,
      hasBus: !stop.is_metro_interchange,
      hasMetro: stop.is_metro_interchange,
    }));
  }, [localStops, isEditing, draftQuery]);

  const suggestions = remoteResults ?? localFallbackItems;

  const handleChoose = (item: GeocodePlaceResult) => {
    onSelectEndpoint({
      label: item.label,
      subtitle: item.subtitle,
      stopId: item.stopId,
      point: { lat: item.lat, lng: item.lng },
    });
    setDraftQuery(item.label);
    setIsEditing(false);
    setIsOpen(false);
  };

  const handleClear = () => {
    setDraftQuery('');
    setIsEditing(true);
    setRemoteResults(null);
    onSelectEndpoint(null);
    setIsOpen(true);
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={fieldId} className="sr-only">
        {roleLabel}
      </label>

      <div className="flex items-center gap-1 pr-10">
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
            setDraftQuery(selected?.label ?? '');
            setIsEditing(true);
            setIsOpen(true);
          }}
          onChange={(event) => {
            const nextValue = event.target.value;
            setDraftQuery(nextValue);
            setIsEditing(true);
            setIsOpen(true);
            if (!nextValue.trim()) {
              onSelectEndpoint(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsOpen(false);
              setIsEditing(false);
            } else if (event.key === 'Enter' && isOpen && suggestions.length > 0) {
              event.preventDefault();
              handleChoose(suggestions[0]);
            }
          }}
          className="h-11 min-w-0 flex-1 bg-transparent text-[16px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none sm:text-[14px]"
        />

        {isSearching && isOpen && (
          <Loader2
            className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400"
            aria-hidden="true"
          />
        )}

        {query && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${roleLabel.toLowerCase()}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {trailingAction}
      </div>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${roleLabel} suggestions`}
          className="panel-scroll absolute top-full -right-3 -left-[36px] z-50 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-slate-200/95 bg-white p-1.5 shadow-[0_14px_40px_rgba(15,23,42,0.16)]"
        >
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-500">
              {isSearching
                ? 'Searching stops, schools, offices & landmarks...'
                : 'No exact text match — try a nearby area name or drop a pin below.'}
            </div>
          ) : (
            suggestions.map((item) => {
              const isSelected =
                (item.stopId && item.stopId === selected?.stopId) ||
                item.label === selected?.label;
              const isOtherEndpoint =
                Boolean(excludedStopId) && item.stopId === excludedStopId;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={Boolean(isSelected)}
                  onClick={() => handleChoose(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors',
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-900 hover:bg-slate-100/90',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        'truncate text-[13px] font-semibold tracking-tight',
                        isSelected ? 'text-white' : 'text-slate-900',
                      )}
                    >
                      {item.label}
                    </p>
                    <p
                      className={cn(
                        'truncate text-[11px]',
                        isSelected ? 'text-slate-300' : 'text-slate-500',
                      )}
                    >
                      {item.subtitle}
                      {isOtherEndpoint ? ' · Selected on other field' : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {item.kind === 'place' ? (
                      <PlaceCategoryBadge
                        category={item.category}
                        isSelected={Boolean(isSelected)}
                      />
                    ) : (
                      <>
                        {item.hasBus && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                              isSelected
                                ? 'bg-white/15 text-white'
                                : 'bg-blue-50 text-blue-700',
                            )}
                          >
                            <Bus className="h-2.5 w-2.5" aria-hidden="true" />
                            Bus
                          </span>
                        )}
                        {item.hasMetro && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                              isSelected
                                ? 'bg-emerald-400/20 text-emerald-200'
                                : 'bg-emerald-50 text-emerald-700',
                            )}
                          >
                            <TrainFront className="h-2.5 w-2.5" aria-hidden="true" />
                            Metro
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
          {onPickOnMap && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsEditing(false);
                onPickOnMap();
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-slate-100 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>Drop a pin anywhere in Bengaluru</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function JourneySearch({
  stops,
  origin,
  destination,
  userLocation,
  gpsStatus,
  gpsMessage,
  focusOriginNonce,
  variant = 'hero',
  filter = 'balanced',
  onChangeFilter,
  departureTime = null,
  onChangeDepartureTime,
  recentTrips = [],
  onSelectRecentTrip,
  onSubmitSearch,
  onRequestMapPick,
  onSelectOrigin,
  onSelectDestination,
  onSwap,
  onRequestLocation,
}: JourneySearchProps) {
  const originInputRef = useRef<HTMLInputElement | null>(null);
  const destinationInputRef = useRef<HTMLInputElement | null>(null);
  const [swapTurns, setSwapTurns] = useState(0);

  useEffect(() => {
    if (focusOriginNonce > 0) {
      originInputRef.current?.focus();
    }
  }, [focusOriginNonce]);

  const sameEndpoint =
    Boolean(origin?.stopId) &&
    Boolean(destination?.stopId) &&
    origin?.stopId === destination?.stopId;

  const canSubmit = Boolean(origin && destination && !sameEndpoint);

  return (
    <div className="space-y-3">
      {/* Unified Connected From / To Input Card */}
      <div className="relative rounded-2xl border border-slate-200/90 bg-slate-50/80 px-3 py-1 shadow-inner">
        <div className="flex items-stretch gap-2.5">
          {/* Vertical dotted connector track (○ -> ●) with cute live commuter bead */}
          <div
            aria-hidden="true"
            className="flex w-3.5 shrink-0 flex-col items-center py-4"
          >
            <span className="relative flex h-3 w-3 items-center justify-center">
              <span className="blrgo-origin-ripple absolute h-3.5 w-3.5 rounded-full bg-emerald-400/50" />
              <span className="relative h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-white" />
            </span>
            <span className="relative my-1 w-px flex-1 border-l border-dashed border-slate-300">
              <span className="blrgo-track-dot absolute left-0 h-2 w-2 rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.65)]" />
            </span>
            <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
          </div>

          {/* Dual Inputs */}
          <div className="min-w-0 flex-1 divide-y divide-slate-200/80">
            <InlinePlaceInput
              roleLabel="Origin"
              placeholder="From stop, college, or landmark"
              localStops={stops}
              selected={origin}
              excludedStopId={destination?.stopId}
              inputRef={originInputRef}
              onPickOnMap={onRequestMapPick ? () => onRequestMapPick('origin') : undefined}
              onSelectEndpoint={onSelectOrigin}
              trailingAction={
                <button
                  type="button"
                  disabled={gpsStatus === 'detecting'}
                  aria-busy={gpsStatus === 'detecting'}
                  onClick={onRequestLocation}
                  title="Use current GPS location"
                  aria-label="Use current GPS location"
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-slate-900',
                    gpsStatus === 'detecting'
                      ? 'cursor-wait text-blue-600'
                      : userLocation && gpsStatus === 'ready'
                        ? 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                        : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900',
                  )}
                >
                  <LocateFixed
                    className={cn(
                      'h-4 w-4',
                      gpsStatus === 'detecting' && 'animate-spin',
                    )}
                    aria-hidden="true"
                  />
                </button>
              }
            />

            <InlinePlaceInput
              roleLabel="Destination"
              placeholder="Where to? (stop, mall, office)"
              localStops={stops}
              selected={destination}
              excludedStopId={origin?.stopId}
              inputRef={destinationInputRef}
              onPickOnMap={onRequestMapPick ? () => onRequestMapPick('destination') : undefined}
              onSelectEndpoint={onSelectDestination}
            />
          </div>
        </div>

        {/* Circular Swap Button */}
        <button
          type="button"
          onClick={() => {
            setSwapTurns((turns) => turns + 1);
            onSwap();
          }}
          aria-label="Swap origin and destination"
          title="Swap origin and destination"
          className="absolute top-1/2 right-2.5 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 shadow-sm transition-all duration-200 hover:scale-105 hover:border-slate-300 hover:text-slate-950 active:scale-90 focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <ArrowUpDown
            className="blrgo-spring-rotate h-3.5 w-3.5"
            style={{ transform: `rotate(${swapTurns * 180}deg)` }}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Slim Horizontal Quick-Destination Chips */}
      <div
        aria-label="Popular destinations"
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pr-6 pb-0.5 [mask-image:linear-gradient(to_right,black_88%,transparent_100%)]"
      >
        {QUICK_DESTINATIONS.map((chip, chipIdx) => {
          const matchedStop = stops.find((s) => s.id === chip.stopId);
          const isSelected = destination?.stopId === chip.stopId;
          return (
            <button
              key={chip.stopId}
              type="button"
              style={{ animationDelay: `${120 + chipIdx * 55}ms` }}
              onClick={() => {
                onSelectDestination({
                  label: matchedStop?.name ?? chip.label,
                  subtitle: matchedStop?.area ?? 'Bengaluru',
                  stopId: chip.stopId,
                  point: matchedStop
                    ? { lat: matchedStop.lat, lng: matchedStop.lng }
                    : chip.fallbackLatLng,
                });
                if (!origin) {
                  originInputRef.current?.focus();
                }
              }}
              className={cn(
                'blrgo-chip-enter group inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-slate-900',
                isSelected
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
              )}
            >
              <MapPin
                className="h-3 w-3 opacity-70 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
                aria-hidden="true"
              />
              <span>{chip.label}</span>
            </button>
          );
        })}
      </div>

      {/* Recent Trips History Chips */}
      {variant === 'hero' && recentTrips.length > 0 && onSelectRecentTrip && (
        <div
          aria-label="Recent trips"
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <History className="h-3 w-3" aria-hidden="true" />
            Recent
          </span>
          {recentTrips.map((trip) => (
            <button
              key={trip.id}
              type="button"
              onClick={() => onSelectRecentTrip(trip)}
              className="inline-flex max-w-[220px] shrink-0 items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-950"
            >
              <span className="truncate">{trip.origin.label.split('(')[0].trim()}</span>
              <span className="text-slate-400">→</span>
              <span className="truncate">{trip.destination.label.split('(')[0].trim()}</span>
            </button>
          ))}
        </div>
      )}

      {/* Hero Stage Departure Time + Route Preference + Search CTA */}
      {variant === 'hero' && (
        <div className="space-y-3 pt-1">
          {onChangeDepartureTime && (
            <div
              aria-label="Departure time"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Departure time</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={departureTime === null}
                  onClick={() => onChangeDepartureTime(null)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
                    departureTime === null
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  Now (IST)
                </button>

                <input
                  type="time"
                  aria-label="Choose departure time"
                  value={departureTime ?? ''}
                  onChange={(e) =>
                    onChangeDepartureTime(e.target.value ? e.target.value : null)
                  }
                  className={cn(
                    'h-7 rounded-lg border px-2 text-xs font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-slate-900',
                    departureTime !== null
                      ? 'border-slate-900 bg-white text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                  )}
                />
              </div>
            </div>
          )}

          {onChangeFilter && (
            <div
              role="tablist"
              aria-label="Route preference"
              className="relative grid grid-cols-3 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
            >
              <span
                aria-hidden="true"
                className="blrgo-sliding-pill pointer-events-none absolute top-1 bottom-1 left-1 z-0 w-[calc((100%-0.5rem)/3)] rounded-lg bg-white shadow-xs"
                style={{
                  transform: `translateX(${Math.max(0, HERO_FILTER_OPTIONS.findIndex((i) => i.value === filter)) * 100}%)`,
                }}
              />
              {HERO_FILTER_OPTIONS.map((item) => {
                const active = filter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeFilter(item.value)}
                    className={cn(
                      'relative z-10 rounded-lg px-2 py-2 text-xs font-semibold tracking-tight transition-colors active:scale-[0.97]',
                      active
                        ? 'text-slate-900'
                        : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {onSubmitSearch && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={onSubmitSearch}
              className={cn(
                'group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl px-4 text-sm font-semibold tracking-tight transition-all duration-200 focus-visible:outline-2 focus-visible:outline-slate-900',
                canSubmit
                  ? 'bg-slate-900 text-white shadow-md hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-lg active:scale-[0.98]'
                  : 'cursor-not-allowed bg-slate-200 text-slate-400',
              )}
            >
              {canSubmit && (
                <span
                  aria-hidden="true"
                  className="blrgo-cta-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                />
              )}
              <span className="relative z-10">Find Best Routes</span>
              <ArrowRight
                className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      )}

      {/* Non-blocking GPS / Endpoint Notices */}
      {sameEndpoint && (
        <p
          role="alert"
          className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-1.5 text-xs font-medium text-rose-700"
        >
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Choose a different destination.</span>
        </p>
      )}

      {gpsStatus === 'error' && (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-[11px] font-medium text-amber-800"
        >
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Location unavailable — type any Bengaluru address, school, or stop above.</span>
        </p>
      )}

      {gpsStatus === 'outside_corridor' && (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-[11px] font-medium text-amber-800"
        >
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Outside Bengaluru (&gt;5 km) — matched to nearest Bengaluru stop.</span>
        </p>
      )}

      {gpsStatus === 'ready' && gpsMessage && userLocation && (
        <p className="truncate px-1 text-[11px] font-medium text-emerald-700">
          {gpsMessage}
        </p>
      )}
    </div>
  );
}
