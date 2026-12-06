'use client';

import { Bus, Map as MapIcon, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { isOutsideCorridor, isValidLatLng } from '@/lib/geo';
import {
  buildCoPilotSteps,
  buildTransitGraph,
  findNearbyStops,
  planJourneys,
  rerouteFromStop,
} from '@/lib/routingEngine';
import type {
  CorridorPreset,
  JourneyOption,
  JourneySearchResult,
  LatLngPoint,
  RouteFilterMode,
  TransitNetwork,
} from '@/types/transit';
import { CoPilotGuide } from './CoPilotGuide';
import { type GpsDetectionStatus, JourneySearch } from './JourneySearch';
import { NearbyStops } from './NearbyStops';
import { RouteComparisonCards } from './RouteComparisonCards';
import { TransitMap } from './TransitMap';

export interface CommuterShellProps {
  initialNetwork: TransitNetwork;
}

type JourneyStep = 1 | 2 | 3 | 4 | 5;
type MobileView = 'planner' | 'map';

const STEP_LABELS: { step: JourneyStep; shortLabel: string }[] = [
  { step: 1, shortLabel: 'Enter' },
  { step: 2, shortLabel: 'Stops' },
  { step: 3, shortLabel: 'Routes' },
  { step: 4, shortLabel: 'Compare' },
  { step: 5, shortLabel: 'Co-Pilot' },
];

function getDefaultSelectedOption(result: JourneySearchResult | null): JourneyOption | null {
  if (!result) return null;
  return result.primaryOptions[0] ?? result.fallbackOptions[0] ?? null;
}

function getCurrentPositionWithTimeout(
  options: PositionOptions,
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export function CommuterShell({ initialNetwork }: CommuterShellProps) {
  const graph = useMemo(() => buildTransitGraph(initialNetwork), [initialNetwork]);

  const [currentStep, setCurrentStep] = useState<JourneyStep>(1);
  const [mobileView, setMobileView] = useState<MobileView>('planner');

  const [originStopId, setOriginStopId] = useState<string | null>(null);
  const [destinationStopId, setDestinationStopId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [filter, setFilter] = useState<RouteFilterMode>('cheapest');

  const [gpsStatus, setGpsStatus] = useState<GpsDetectionStatus>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [outsideCorridor, setOutsideCorridor] = useState(false);
  const [focusOriginNonce, setFocusOriginNonce] = useState(0);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [reroutedResult, setReroutedResult] = useState<JourneySearchResult | null>(null);
  const [rerouteNotice, setRerouteNotice] = useState<string | null>(null);
  const [activeLegIndex, setActiveLegIndex] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);

  const originStop = useMemo(
    () => initialNetwork.stops.find((s) => s.id === originStopId) ?? null,
    [initialNetwork.stops, originStopId],
  );
  const destinationStop = useMemo(
    () => initialNetwork.stops.find((s) => s.id === destinationStopId) ?? null,
    [initialNetwork.stops, destinationStopId],
  );

  // Nearby stops ranked by 1.35x Haversine walking distance
  const originNearby = useMemo(() => {
    const anchorPoint =
      userLocation ??
      (originStop ? { lat: originStop.lat, lng: originStop.lng } : null);
    if (!anchorPoint) return [];
    return findNearbyStops(anchorPoint, initialNetwork, 5);
  }, [userLocation, originStop, initialNetwork]);

  const destinationNearby = useMemo(() => {
    if (!destinationStop) return [];
    return findNearbyStops(
      { lat: destinationStop.lat, lng: destinationStop.lng },
      initialNetwork,
      3,
    );
  }, [destinationStop, initialNetwork]);

  // Planned journeys (or active rerouted search result if "Missed Bus / Stuck?" was used)
  const baseSearchResult = useMemo<JourneySearchResult | null>(() => {
    if (!originStopId || !destinationStopId || originStopId === destinationStopId) {
      return null;
    }
    return planJourneys({
      originStopId,
      destinationStopId,
      originPoint: userLocation ?? undefined,
      filter,
      graph,
    });
  }, [originStopId, destinationStopId, userLocation, filter, graph]);

  const activeSearchResult = reroutedResult ?? baseSearchResult;

  const selectedOption = useMemo<JourneyOption | null>(() => {
    if (!activeSearchResult) return null;
    const allOptions = [
      ...activeSearchResult.primaryOptions,
      ...activeSearchResult.fallbackOptions,
    ];
    return (
      allOptions.find((opt) => opt.id === selectedOptionId) ??
      getDefaultSelectedOption(activeSearchResult)
    );
  }, [activeSearchResult, selectedOptionId]);

  const coPilotSteps = useMemo(() => {
    if (!selectedOption) return [];
    return buildCoPilotSteps(selectedOption, graph);
  }, [selectedOption, graph]);

  const maxUnlockedStep: JourneyStep = useMemo(() => {
    if (!originStopId || !destinationStopId || originStopId === destinationStopId) {
      return 1;
    }
    if (selectedOption) return 5;
    return 4;
  }, [originStopId, destinationStopId, selectedOption]);

  const clearRerouteState = useCallback(() => {
    setReroutedResult(null);
    setRerouteNotice(null);
    setActiveLegIndex(0);
    setCompletedStepIds([]);
  }, []);

  const handleSelectOrigin = useCallback(
    (stopId: string | null) => {
      setOriginStopId(stopId);
      setSelectedOptionId(null);
      clearRerouteState();
    },
    [clearRerouteState],
  );

  const handleSelectDestination = useCallback(
    (stopId: string | null) => {
      setDestinationStopId(stopId);
      setSelectedOptionId(null);
      clearRerouteState();
    },
    [clearRerouteState],
  );

  const handleSwap = useCallback(() => {
    setOriginStopId(destinationStopId);
    setDestinationStopId(originStopId);
    setSelectedOptionId(null);
    clearRerouteState();
  }, [originStopId, destinationStopId, clearRerouteState]);

  const handleSelectPreset = useCallback(
    (preset: CorridorPreset) => {
      setOriginStopId(preset.origin_stop_id);
      setDestinationStopId(preset.destination_stop_id);
      setSelectedOptionId(null);
      clearRerouteState();
      setCurrentStep(3);
    },
    [clearRerouteState],
  );

  const handleChangeFilter = useCallback(
    (nextFilter: RouteFilterMode) => {
      setFilter(nextFilter);
      setReroutedResult(null);
      setRerouteNotice(null);
    },
    [],
  );

  const handleRequestLocation = useCallback(async () => {
    setGpsStatus('detecting');
    setGpsMessage(null);
    setOutsideCorridor(false);

    let position: GeolocationPosition | null = null;
    try {
      position = await getCurrentPositionWithTimeout({
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 30000,
      });
    } catch {
      try {
        position = await getCurrentPositionWithTimeout({
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 60000,
        });
      } catch {
        position = null;
      }
    }

    if (!position) {
      setGpsStatus('error');
      setFocusOriginNonce((n) => n + 1);
      return;
    }

    const { latitude, longitude } = position.coords;
    if (!isValidLatLng(latitude, longitude)) {
      setGpsStatus('error');
      setFocusOriginNonce((n) => n + 1);
      return;
    }

    const point: LatLngPoint = { lat: latitude, lng: longitude };
    setUserLocation(point);

    const corridorCheck = isOutsideCorridor(
      latitude,
      longitude,
      initialNetwork.stops,
      5.0,
    );

    if (corridorCheck.nearestStop) {
      setOriginStopId(corridorCheck.nearestStop.id);
      setSelectedOptionId(null);
      clearRerouteState();
    }

    if (corridorCheck.outside) {
      setOutsideCorridor(true);
      setGpsStatus('outside_corridor');
      setGpsMessage(null);
    } else {
      setOutsideCorridor(false);
      setGpsStatus('ready');
      setGpsMessage(
        corridorCheck.nearestStop
          ? `GPS locked — nearest stop: ${corridorCheck.nearestStop.name} (${corridorCheck.nearestKm.toFixed(1)} km)`
          : 'GPS location detected',
      );
    }
  }, [initialNetwork.stops, clearRerouteState]);

  const handleSelectOption = useCallback((option: JourneyOption) => {
    setSelectedOptionId(option.id);
    setActiveLegIndex(0);
    setCompletedStepIds([]);
    setCurrentStep((prev) => (prev === 3 ? 4 : prev));
  }, []);

  const handleStartCoPilot = useCallback(() => {
    if (!selectedOption) return;
    setSelectedOptionId(selectedOption.id);
    setActiveLegIndex(0);
    setCurrentStep(5);
  }, [selectedOption]);

  const handleToggleStepComplete = useCallback((stepId: string) => {
    setCompletedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId],
    );
  }, []);

  const handleMissedBusReroute = useCallback(
    (currentStopId: string, missedRouteId: string) => {
      if (!destinationStopId) return;
      const updated = rerouteFromStop({
        currentStopId,
        destinationStopId,
        missedRouteId,
        filter,
        graph,
      });
      setReroutedResult(updated);
      const nextBest = getDefaultSelectedOption(updated);
      setSelectedOptionId(nextBest?.id ?? null);
      setActiveLegIndex(0);
      setCompletedStepIds([]);
      setRerouteNotice(
        'Recalculating next BMTC bus, Namma Metro, or fair-fare fallback from your current stop — active leg guidance will update immediately.',
      );
    },
    [destinationStopId, filter, graph],
  );

  const handleClearJourney = useCallback(() => {
    setCurrentStep(1);
    setMobileView('planner');
    setOriginStopId(null);
    setDestinationStopId(null);
    setUserLocation(null);
    setFilter('cheapest');
    setGpsStatus('idle');
    setGpsMessage(null);
    setOutsideCorridor(false);
    setSelectedOptionId(null);
    clearRerouteState();
  }, [clearRerouteState]);

  const handleMapSelectStop = useCallback(
    (stopId: string) => {
      if (!originStopId || currentStep === 1) {
        if (!originStopId) {
          handleSelectOrigin(stopId);
          return;
        }
        if (!destinationStopId && stopId !== originStopId) {
          handleSelectDestination(stopId);
          return;
        }
      }
      if (currentStep === 2) {
        if (stopId !== destinationStopId) {
          handleSelectOrigin(stopId);
        }
      }
    },
    [
      originStopId,
      destinationStopId,
      currentStep,
      handleSelectOrigin,
      handleSelectDestination,
    ],
  );

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:h-dvh lg:grid-cols-[minmax(400px,480px)_1fr] lg:overflow-hidden">
      {/* Left Pane: Sticky Header + 5-Step Stepper + Scrollable Planner Content */}
      <aside className="flex flex-col border-b border-slate-200/80 bg-slate-50 lg:h-dvh lg:border-r lg:border-b-0">
        {/* Sticky Top Chrome */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
                <Bus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[20px] font-semibold leading-[1.2] text-slate-900">
                  Namma Transit
                </p>
                <p className="truncate text-[12px] font-semibold text-slate-500">
                  North–Central Bengaluru Co-Pilot
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearJourney}
              title="Clear your selected origin, destination, and Co-Pilot progress to plan a new trip."
              aria-label="Clear Journey"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/92 px-3 py-2 text-[12px] font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Journey</span>
            </button>
          </div>

          {/* 5-Step Stepper */}
          <nav aria-label="Journey steps" className="mt-3">
            <ol className="grid grid-cols-5 gap-1">
              {STEP_LABELS.map((item) => {
                const isActive = currentStep === item.step;
                const isEnabled = item.step <= maxUnlockedStep;
                return (
                  <li key={item.step}>
                    <button
                      type="button"
                      disabled={!isEnabled}
                      onClick={() => {
                        if (!isEnabled) return;
                        setCurrentStep(item.step);
                        setMobileView('planner');
                      }}
                      aria-current={isActive ? 'step' : undefined}
                      className={cn(
                        'flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                        isActive
                          ? 'bg-[#0F766E] text-white shadow-sm'
                          : isEnabled
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                            : 'cursor-not-allowed bg-slate-100/60 text-slate-400',
                      )}
                    >
                      <span className="font-mono tabular-nums">{item.step}.</span>
                      <span className="truncate">{item.shortLabel}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Mobile Sticky Planner | Map Segmented Toggle */}
          <div
            role="tablist"
            aria-label="Mobile view switcher"
            className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'planner'}
              onClick={() => setMobileView('planner')}
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                mobileView === 'planner'
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/70',
              )}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Planner</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'map'}
              onClick={() => setMobileView('map')}
              className={cn(
                'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                mobileView === 'map'
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/70',
              )}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              <span>Map</span>
            </button>
          </div>
        </header>

        {/* Scrollable Planner Content (hidden on mobile when Map tab active) */}
        <main
          className={cn(
            'flex-1 overflow-y-auto p-4 lg:p-6',
            mobileView === 'map' ? 'hidden lg:block' : 'block',
          )}
        >
          {currentStep === 1 && (
            <JourneySearch
              stops={initialNetwork.stops}
              presets={initialNetwork.presets}
              originStopId={originStopId}
              destinationStopId={destinationStopId}
              userLocation={userLocation}
              filter={filter}
              gpsStatus={gpsStatus}
              gpsMessage={gpsMessage}
              focusOriginNonce={focusOriginNonce}
              onSelectOrigin={handleSelectOrigin}
              onSelectDestination={handleSelectDestination}
              onSwap={handleSwap}
              onSelectPreset={handleSelectPreset}
              onChangeFilter={handleChangeFilter}
              onRequestLocation={handleRequestLocation}
              onSubmitSearch={() => setCurrentStep(2)}
            />
          )}

          {currentStep === 2 && (
            <NearbyStops
              originNearby={originNearby}
              destinationNearby={destinationNearby}
              selectedOriginStopId={originStopId}
              selectedDestinationStopId={destinationStopId}
              userLocation={userLocation}
              outsideCorridor={outsideCorridor}
              onSelectOriginStop={handleSelectOrigin}
              onSelectDestinationStop={handleSelectDestination}
              onContinueToRoutes={() => setCurrentStep(3)}
              onBackToSearch={() => setCurrentStep(1)}
            />
          )}

          {(currentStep === 3 || currentStep === 4) && (
            <RouteComparisonCards
              searchResult={activeSearchResult}
              filter={filter}
              selectedOptionId={selectedOption?.id ?? null}
              onChangeFilter={handleChangeFilter}
              onSelectOption={handleSelectOption}
              onStartCoPilot={handleStartCoPilot}
              onBackToStops={() => setCurrentStep(2)}
            />
          )}

          {currentStep === 5 && selectedOption && (
            <CoPilotGuide
              option={selectedOption}
              steps={coPilotSteps}
              activeLegIndex={activeLegIndex}
              completedStepIds={completedStepIds}
              rerouteNotice={rerouteNotice}
              onToggleStepComplete={handleToggleStepComplete}
              onSelectLeg={(legIndex) => {
                setActiveLegIndex(legIndex);
              }}
              onMissedBusReroute={handleMissedBusReroute}
              onBackToRoutes={() => setCurrentStep(4)}
            />
          )}
        </main>
      </aside>

      {/* Right Pane: Single Persistently Mounted Leaflet TransitMap */}
      <section
        aria-label="Interactive Bengaluru corridor transit map"
        className={cn(
          'relative h-[calc(100dvh-168px)] min-h-[380px] w-full bg-slate-100 lg:h-full lg:block',
          mobileView === 'planner' ? 'hidden lg:block' : 'block',
        )}
      >
        <TransitMap
          stops={initialNetwork.stops}
          selectedOption={selectedOption}
          originStopId={originStopId}
          destinationStopId={destinationStopId}
          userLocation={userLocation}
          activeLegIndex={activeLegIndex}
          onSelectStop={handleMapSelectStop}
        />
      </section>
    </div>
  );
}
