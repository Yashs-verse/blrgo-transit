'use client';

import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Navigation,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiClientError,
  fetchNearbyStops,
  fetchStopDetail,
  planJourney,
  rerouteJourney,
} from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import type {
  JourneyOption,
  JourneySearchResult,
  LatLngPoint,
  NearbyStopResult,
  Route,
  RouteFilterMode,
  Stop,
  StopDepartureSchedule,
  TransitNetwork,
} from '@/types/transit';
import { CoPilotGuide } from './CoPilotGuide';
import {
  type GpsDetectionStatus,
  JourneySearch,
  type RecentTripItem,
  type SelectedEndpoint,
} from './JourneySearch';
import { NearbyStops } from './NearbyStops';
import { RouteComparisonCards } from './RouteComparisonCards';
import { TransitMap } from './TransitMap';

export interface CommuterShellProps {
  initialNetwork: TransitNetwork;
  networkError?: string | null;
  onRetryNetwork?: () => void;
}

const BENGALURU_FALLBACK_POINT: LatLngPoint = { lat: 12.9767, lng: 77.5713 };
const RECENT_TRIPS_STORAGE_KEY = 'blrgo_recent_trips_v1';

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function getDefaultSelectedOption(
  result: JourneySearchResult | null,
): JourneyOption | null {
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

function getFriendlyErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError && err.message) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

function areEndpointsValidPair(
  origin: SelectedEndpoint | null,
  destination: SelectedEndpoint | null,
): boolean {
  if (!origin || !destination) return false;
  if (!origin.stopId && !origin.point) return false;
  if (!destination.stopId && !destination.point) return false;
  if (origin.stopId && destination.stopId && origin.stopId === destination.stopId) {
    return false;
  }
  return true;
}

export function CommuterShell({
  initialNetwork,
  networkError,
  onRetryNetwork,
}: CommuterShellProps) {
  // Search-first menu stage -> animated Map + Route Options stage
  const [viewStage, setViewStage] = useState<'search' | 'map'>('search');
  const [pickRole, setPickRole] = useState<'origin' | 'destination' | null>(null);

  const [origin, setOrigin] = useState<SelectedEndpoint | null>(null);
  const [destination, setDestination] = useState<SelectedEndpoint | null>(null);
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [filter, setFilter] = useState<RouteFilterMode>('balanced');
  const [departureTime, setDepartureTime] = useState<string | null>(null);
  const [departureMinsVal, setDepartureMinsVal] = useState<number | null>(null);
  const [scheduleLabel, setScheduleLabel] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'google_live' | 'gtfs_schedule' | null>(null);
  const [recentTrips, setRecentTrips] = useState<RecentTripItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || typeof window === 'undefined') return;
      try {
        const raw = window.localStorage.getItem(RECENT_TRIPS_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as RecentTripItem[];
        if (Array.isArray(parsed)) {
          setRecentTrips(parsed.slice(0, 4));
        }
      } catch {
        // Ignore storage quota/parse errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [gpsStatus, setGpsStatus] = useState<GpsDetectionStatus>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [focusOriginNonce, setFocusOriginNonce] = useState(0);

  // Journey planning via /api/plan
  const [searchResult, setSearchResult] = useState<JourneySearchResult | null>(null);
  const [isPlanning, setIsPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const planRequestSeq = useRef(0);

  // Route selection & Active Navigation (Co-Pilot)
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [activeLegIndex, setActiveLegIndex] = useState(0);

  // Missed-bus reroute via /api/reroute
  const [isRerouting, setIsRerouting] = useState(false);
  const [rerouteNotice, setRerouteNotice] = useState<string | null>(null);
  const [rerouteError, setRerouteError] = useState<string | null>(null);
  const rerouteRequestSeq = useRef(0);

  // Nearby & On-demand Stop Detail Card via /api/stops
  const [overlayMode, setOverlayMode] = useState<'none' | 'nearby' | 'stop'>('none');
  const [inspectedStopId, setInspectedStopId] = useState<string | null>(null);
  const [inspectedStopDetail, setInspectedStopDetail] = useState<{
    stop: Stop;
    routes: Route[];
    upcomingDepartures?: StopDepartureSchedule[];
    departureTimeLabel?: string;
  } | null>(null);
  const [isLoadingStopDetail, setIsLoadingStopDetail] = useState(false);
  const stopDetailSeq = useRef(0);

  const [nearbyStops, setNearbyStops] = useState<NearbyStopResult[]>([]);
  const [isLoadingNearby, setIsLoadingNearby] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyNotice, setNearbyNotice] = useState<string | null>(null);
  const [nearbyTimeLabel, setNearbyTimeLabel] = useState<string | null>(null);
  const nearbyRequestSeq = useRef(0);

  // Mobile sheet expansion
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(true);

  const stopsById = useMemo(() => {
    const map = new Map<string, Stop>();
    for (const s of initialNetwork.stops) map.set(s.id, s);
    for (const n of nearbyStops) map.set(n.stop.id, n.stop);
    if (inspectedStopDetail) {
      map.set(inspectedStopDetail.stop.id, inspectedStopDetail.stop);
    }
    if (searchResult?.originStop) map.set(searchResult.originStop.id, searchResult.originStop);
    if (searchResult?.destinationStop) {
      map.set(searchResult.destinationStop.id, searchResult.destinationStop);
    }
    return map;
  }, [initialNetwork.stops, nearbyStops, inspectedStopDetail, searchResult]);

  const hasValidPair = areEndpointsValidPair(origin, destination);

  const triggerPlan = useCallback(
    (
      nextOrigin: SelectedEndpoint | null,
      nextDest: SelectedEndpoint | null,
      nextLocation: LatLngPoint | null,
      nextPreference: RouteFilterMode,
      nextDepartureTime: string | null = departureTime,
    ) => {
      if (!areEndpointsValidPair(nextOrigin, nextDest) || !nextOrigin || !nextDest) {
        planRequestSeq.current += 1;
        setSearchResult(null);
        setScheduleLabel(null);
        setDepartureMinsVal(null);
        setDataSource(null);
        setPlanError(null);
        setIsPlanning(false);
        setSelectedOptionId(null);
        setIsNavigating(false);
        return;
      }

      const reqId = ++planRequestSeq.current;
      setIsPlanning(true);
      setPlanError(null);

      planJourney({
        originStopId: nextOrigin.stopId,
        originPoint: !nextOrigin.stopId ? nextOrigin.point : undefined,
        destinationStopId: nextDest.stopId,
        destinationPoint: !nextDest.stopId ? nextDest.point : undefined,
        userLocation: nextLocation ?? undefined,
        preference: nextPreference,
        departureTime: nextDepartureTime ?? undefined,
      })
        .then((response) => {
          if (reqId !== planRequestSeq.current) return;
          setSearchResult(response.result);
          setScheduleLabel(response.departureTimeLabel ?? null);
          setDepartureMinsVal(response.departureMins ?? null);
          setDataSource(response.dataSource ?? 'gtfs_schedule');
          setSelectedOptionId((prevId) => {
            const all = [
              ...response.result.primaryOptions,
              ...response.result.fallbackOptions,
            ];
            if (prevId && all.some((opt) => opt.id === prevId)) {
              return prevId;
            }
            return getDefaultSelectedOption(response.result)?.id ?? null;
          });
          setMobileSheetExpanded(true);
        })
        .catch((err) => {
          if (reqId !== planRequestSeq.current) return;
          setPlanError(
            getFriendlyErrorMessage(err, 'Unable to load transit routes. Please retry.'),
          );
        })
        .finally(() => {
          if (reqId === planRequestSeq.current) {
            setIsPlanning(false);
          }
        });
    },
    [departureTime],
  );

  const selectedOption = useMemo<JourneyOption | null>(() => {
    if (!searchResult) return null;
    const allOptions = [
      ...searchResult.primaryOptions,
      ...searchResult.fallbackOptions,
    ];
    return (
      allOptions.find((opt) => opt.id === selectedOptionId) ??
      getDefaultSelectedOption(searchResult)
    );
  }, [searchResult, selectedOptionId]);

  const clearTripOverlays = useCallback(() => {
    setIsNavigating(false);
    setActiveLegIndex(0);
    setRerouteNotice(null);
    setRerouteError(null);
  }, []);

  const handleSelectOrigin = useCallback(
    (endpoint: SelectedEndpoint | null) => {
      setOrigin(endpoint);
      setSelectedOptionId(null);
      clearTripOverlays();
      if (viewStage === 'map') {
        triggerPlan(endpoint, destination, userLocation, filter);
      }
    },
    [clearTripOverlays, viewStage, triggerPlan, destination, userLocation, filter],
  );

  const handleSelectDestination = useCallback(
    (endpoint: SelectedEndpoint | null) => {
      setDestination(endpoint);
      setSelectedOptionId(null);
      clearTripOverlays();
      if (viewStage === 'map') {
        triggerPlan(origin, endpoint, userLocation, filter);
      }
    },
    [clearTripOverlays, viewStage, triggerPlan, origin, userLocation, filter],
  );

  const handleSwap = useCallback(() => {
    const nextOrigin = destination;
    const nextDest = origin;
    setOrigin(nextOrigin);
    setDestination(nextDest);
    setSelectedOptionId(null);
    clearTripOverlays();
    if (viewStage === 'map') {
      triggerPlan(nextOrigin, nextDest, userLocation, filter);
    }
  }, [origin, destination, clearTripOverlays, viewStage, triggerPlan, userLocation, filter]);

  const saveRecentTrip = useCallback(
    (orig: SelectedEndpoint | null, dest: SelectedEndpoint | null) => {
      if (!orig || !dest || typeof window === 'undefined') return;
      const id = `${orig.stopId ?? orig.label}->${dest.stopId ?? dest.label}`;
      setRecentTrips((prev) => {
        const next = [
          { id, origin: orig, destination: dest },
          ...prev.filter((item) => item.id !== id),
        ].slice(0, 4);
        try {
          window.localStorage.setItem(
            RECENT_TRIPS_STORAGE_KEY,
            JSON.stringify(next),
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [],
  );

  const handleSubmitSearch = useCallback(() => {
    if (!areEndpointsValidPair(origin, destination)) return;
    saveRecentTrip(origin, destination);
    setOverlayMode('none');
    setInspectedStopId(null);
    setViewStage('map');
    setMobileSheetExpanded(true);
    triggerPlan(origin, destination, userLocation, filter);
  }, [origin, destination, saveRecentTrip, userLocation, filter, triggerPlan]);

  const handleSelectRecentTrip = useCallback(
    (trip: RecentTripItem) => {
      setOrigin(trip.origin);
      setDestination(trip.destination);
      setOverlayMode('none');
      setInspectedStopId(null);
      setViewStage('map');
      setMobileSheetExpanded(true);
      triggerPlan(trip.origin, trip.destination, userLocation, filter);
    },
    [userLocation, filter, triggerPlan],
  );

  const loadNearbyViaApi = useCallback(
    async (point: LatLngPoint, notice: string | null = null) => {
      const reqId = ++nearbyRequestSeq.current;
      setIsLoadingNearby(true);
      setNearbyError(null);
      setNearbyNotice(notice);

      try {
        const res = await fetchNearbyStops(
          point.lat,
          point.lng,
          8,
          undefined,
          departureTime ?? undefined,
        );
        if (reqId !== nearbyRequestSeq.current) return;
        setNearbyStops(res.nearbyStops);
        setNearbyTimeLabel(res.departureTimeLabel ?? null);
        if (res.outsideCorridor) {
          setNearbyNotice('Outside Bengaluru (>5 km) · Showing closest Bengaluru stops');
        }
      } catch (err) {
        if (reqId !== nearbyRequestSeq.current) return;
        setNearbyError(
          getFriendlyErrorMessage(err, 'Could not load nearby stops. Try again.'),
        );
      } finally {
        if (reqId === nearbyRequestSeq.current) {
          setIsLoadingNearby(false);
        }
      }
    },
    [departureTime],
  );

  const detectBrowserLocation = useCallback(async (): Promise<LatLngPoint | null> => {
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

    if (!position) return null;
    const { latitude, longitude } = position.coords;
    if (!isValidCoord(latitude, longitude)) return null;
    return { lat: latitude, lng: longitude };
  }, []);

  const handleRequestLocation = useCallback(async () => {
    setGpsStatus('detecting');
    setGpsMessage(null);

    const point = await detectBrowserLocation();
    if (!point) {
      setGpsStatus('error');
      setFocusOriginNonce((n) => n + 1);
      return;
    }

    setUserLocation(point);
    const reqId = ++nearbyRequestSeq.current;

    try {
      const res = await fetchNearbyStops(point.lat, point.lng, 8);
      if (reqId !== nearbyRequestSeq.current) return;
      setNearbyStops(res.nearbyStops);

      const nearest = res.nearbyStops[0];
      if (nearest) {
        const gpsOrigin: SelectedEndpoint = {
          label: nearest.stop.name,
          subtitle: nearest.stop.area,
          stopId: nearest.stop.id,
          point: { lat: nearest.stop.lat, lng: nearest.stop.lng },
        };
        setOrigin(gpsOrigin);
        setSelectedOptionId(null);
        clearTripOverlays();
        if (viewStage === 'map') {
          triggerPlan(gpsOrigin, destination, point, filter);
        }
      }

      if (res.outsideCorridor) {
        setGpsStatus('outside_corridor');
        setGpsMessage(null);
      } else {
        setGpsStatus('ready');
        setGpsMessage(
          nearest
            ? `GPS locked · ${nearest.stop.name} (${nearest.walkMins} min walk)`
            : 'GPS location active',
        );
      }
    } catch (err) {
      setGpsStatus('error');
      setNearbyError(
        getFriendlyErrorMessage(err, 'Could not match your location to a stop.'),
      );
    }
  }, [detectBrowserLocation, clearTripOverlays, viewStage, triggerPlan, destination, filter]);

  const handleToggleNearby = useCallback(async () => {
    if (overlayMode === 'nearby') {
      setOverlayMode('none');
      setInspectedStopId(null);
      return;
    }

    setOverlayMode('nearby');
    setInspectedStopId(null);
    setMobileSheetExpanded(true);

    if (userLocation) {
      await loadNearbyViaApi(userLocation, 'Ranked by walking distance from GPS');
      return;
    }

    setIsLoadingNearby(true);
    const point = await detectBrowserLocation();
    if (point) {
      setUserLocation(point);
      setGpsStatus('ready');
      await loadNearbyViaApi(point, 'Ranked by walking distance from GPS');
      return;
    }

    const anchor =
      origin?.point ??
      (origin?.stopId && stopsById.get(origin.stopId)
        ? { lat: stopsById.get(origin.stopId)!.lat, lng: stopsById.get(origin.stopId)!.lng }
        : BENGALURU_FALLBACK_POINT);
    const fallbackNote = origin
      ? `Near ${origin.label}`
      : 'Near Majestic hub · Enable GPS for exact location';

    await loadNearbyViaApi(anchor, fallbackNote);
  }, [
    overlayMode,
    userLocation,
    detectBrowserLocation,
    loadNearbyViaApi,
    origin,
    stopsById,
  ]);

  const handleMapSelectStop = useCallback(
    (stopId: string) => {
      setInspectedStopId(stopId);
      setOverlayMode('stop');
      setMobileSheetExpanded(true);

      const seq = ++stopDetailSeq.current;
      setIsLoadingStopDetail(true);
      fetchStopDetail(stopId, undefined, departureTime ?? undefined)
        .then((detail) => {
          if (seq === stopDetailSeq.current) {
            setInspectedStopDetail(detail);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (seq === stopDetailSeq.current) {
            setIsLoadingStopDetail(false);
          }
        });

      const hasInNearby = nearbyStops.some((n) => n.stop.id === stopId);
      if (userLocation && !hasInNearby) {
        void loadNearbyViaApi(userLocation, 'Walking distance from GPS');
      }
    },
    [nearbyStops, userLocation, loadNearbyViaApi, departureTime],
  );

  const handleSelectOption = useCallback((option: JourneyOption) => {
    setSelectedOptionId(option.id);
    setActiveLegIndex(0);
    setRerouteNotice(null);
    setRerouteError(null);
    setIsNavigating(true);
    setOverlayMode('none');
    setInspectedStopId(null);
    setMobileSheetExpanded(true);
  }, []);

  const handleMissedBusReroute = useCallback(
    async (currentStopId: string, missedRouteId: string) => {
      const destStopId =
        destination?.stopId ?? searchResult?.destinationStop?.id ?? null;
      if (!destStopId) return;
      const reqId = ++rerouteRequestSeq.current;
      setIsRerouting(true);
      setRerouteError(null);

      try {
        const res = await rerouteJourney({
          currentStopId,
          destinationStopId: destStopId,
          missedRouteId,
          preference: filter,
          departureTime: departureTime ?? undefined,
        });
        if (reqId !== rerouteRequestSeq.current) return;

        setSearchResult(res.result);
        setScheduleLabel(res.departureTimeLabel ?? null);
        const nextBest = getDefaultSelectedOption(res.result);
        setSelectedOptionId(nextBest?.id ?? null);
        setActiveLegIndex(0);
        setRerouteNotice(
          nextBest
            ? `Rerouted via ${nextBest.title} — route and steps updated.`
            : 'Updated alternatives from your current stop.',
        );
      } catch (err) {
        if (reqId !== rerouteRequestSeq.current) return;
        setRerouteError(
          getFriendlyErrorMessage(err, 'Could not reroute right now. Please retry.'),
        );
      } finally {
        if (reqId === rerouteRequestSeq.current) {
          setIsRerouting(false);
        }
      }
    },
    [destination, searchResult, filter, departureTime],
  );

  const handleBackToSearch = useCallback(() => {
    setPickRole(null);
    setViewStage('search');
    setIsNavigating(false);
    setOverlayMode('none');
    setInspectedStopId(null);
  }, []);

  const handleRequestMapPick = useCallback((role: 'origin' | 'destination') => {
    setPickRole(role);
    setOverlayMode('none');
    setInspectedStopId(null);
    setViewStage('map');
  }, []);

  const handlePickCoordinate = useCallback(
    (point: LatLngPoint) => {
      if (!pickRole) return;
      const pinned: SelectedEndpoint = {
        label: `Pinned (${point.lat.toFixed(4)}, ${point.lng.toFixed(4)})`,
        subtitle: 'Dropped pin in Bengaluru',
        point,
      };
      const nextOrigin = pickRole === 'origin' ? pinned : origin;
      const nextDest = pickRole === 'destination' ? pinned : destination;
      if (pickRole === 'origin') {
        setOrigin(pinned);
      } else {
        setDestination(pinned);
      }
      setPickRole(null);
      if (areEndpointsValidPair(nextOrigin, nextDest)) {
        triggerPlan(nextOrigin, nextDest, userLocation, filter);
      } else {
        setViewStage('search');
      }
    },
    [pickRole, origin, destination, triggerPlan, userLocation, filter],
  );

  const handleReset = useCallback(() => {
    planRequestSeq.current += 1;
    setViewStage('search');
    setOrigin(null);
    setDestination(null);
    setSearchResult(null);
    setSelectedOptionId(null);
    setPlanError(null);
    setOverlayMode('none');
    setInspectedStopId(null);
    setInspectedStopDetail(null);
    setGpsMessage(null);
    clearTripOverlays();
  }, [clearTripOverlays]);

  const inspectedStop = useMemo(() => {
    if (!inspectedStopId) return null;
    if (inspectedStopDetail?.stop.id === inspectedStopId) {
      return inspectedStopDetail.stop;
    }
    return stopsById.get(inspectedStopId) ?? null;
  }, [inspectedStopId, inspectedStopDetail, stopsById]);

  const inspectedNearbyMeta = useMemo(
    () => nearbyStops.find((item) => item.stop.id === inspectedStopId) ?? null,
    [nearbyStops, inspectedStopId],
  );

  const inspectedStopRoutes = useMemo(() => {
    if (!inspectedStopId) return [];
    if (inspectedStopDetail?.stop.id === inspectedStopId) {
      return inspectedStopDetail.routes;
    }
    return inspectedNearbyMeta?.routes ?? [];
  }, [inspectedStopId, inspectedStopDetail, inspectedNearbyMeta]);

  const inspectedUpcomingDepartures = useMemo(() => {
    if (!inspectedStopId) return [];
    if (inspectedStopDetail?.stop.id === inspectedStopId) {
      return inspectedStopDetail.upcomingDepartures ?? [];
    }
    return inspectedNearbyMeta?.upcomingDepartures ?? [];
  }, [inspectedStopId, inspectedStopDetail, inspectedNearbyMeta]);

  const setEndpointFromStopId = useCallback(
    (stopId: string, role: 'origin' | 'destination') => {
      const st = stopsById.get(stopId);
      const endpoint: SelectedEndpoint = {
        label: st?.name ?? stopId,
        subtitle: st?.area,
        stopId,
        point: st ? { lat: st.lat, lng: st.lng } : undefined,
      };
      if (role === 'origin') {
        const nextDest = destination;
        setOrigin(endpoint);
        setOverlayMode('none');
        if (viewStage === 'map' && areEndpointsValidPair(endpoint, nextDest)) {
          triggerPlan(endpoint, nextDest, userLocation, filter);
        }
      } else {
        const nextOrigin = origin;
        setDestination(endpoint);
        setOverlayMode('none');
        if (areEndpointsValidPair(nextOrigin, endpoint)) {
          setViewStage('map');
          triggerPlan(nextOrigin, endpoint, userLocation, filter);
        }
      }
    },
    [stopsById, origin, destination, viewStage, triggerPlan, userLocation, filter],
  );

  // STAGE 1: Interactive Route Selecting Screen (No huge map opened yet!)
  if (viewStage === 'search') {
    return (
      <div className="min-h-dvh w-screen bg-[radial-gradient(ellipse_at_top,_#f8fafc_0%,_#eef2f7_100%)] px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-slate-900">
        <div className="mx-auto flex w-full max-w-[500px] flex-col gap-5 sm:pt-8">
          {/* Top Brand Bar */}
          <header className="animate-panel-enter flex items-center justify-between gap-3">
            <div className="group flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm transition-transform duration-300 group-hover:rotate-12 group-hover:scale-105">
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[18px] font-bold tracking-tight text-slate-900">
                    BLRGo
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
                    Bengaluru
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleNearby}
              aria-pressed={overlayMode === 'nearby'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-tight transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-slate-900',
                overlayMode === 'nearby'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 shadow-xs hover:border-slate-300 hover:text-slate-950',
              )}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nearby</span>
            </button>
          </header>

          {/* Clean Hero Prompt */}
          <div className="space-y-1 px-0.5">
            <h1 className="text-[24px] font-bold tracking-tight text-slate-900 sm:text-[28px]">
              Where to across Bengaluru?
            </h1>
            <p className="text-[13px] text-slate-500 sm:text-sm">
              Search any school, office, landmark, bus stop, or metro station.
            </p>
          </div>

          {networkError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900"
            >
              <span>{networkError}</span>
              {onRetryNetwork && (
                <button
                  type="button"
                  onClick={onRetryNetwork}
                  className="shrink-0 font-semibold underline"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Spacious Glassmorphic Search Card — overflow-visible so dropdown never clips! */}
          <main
            style={{ animationDelay: '70ms' }}
            className="animate-panel-enter rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_14px_40px_rgba(15,23,42,0.07)] backdrop-blur-xl sm:p-5"
          >
            <JourneySearch
              stops={initialNetwork.stops}
              origin={origin}
              destination={destination}
              userLocation={userLocation}
              gpsStatus={gpsStatus}
              gpsMessage={gpsMessage}
              focusOriginNonce={focusOriginNonce}
              variant="hero"
              filter={filter}
              onChangeFilter={(next) => setFilter(next)}
              departureTime={departureTime}
              onChangeDepartureTime={(next) => setDepartureTime(next)}
              recentTrips={recentTrips}
              onSelectRecentTrip={handleSelectRecentTrip}
              onSubmitSearch={handleSubmitSearch}
              onRequestMapPick={handleRequestMapPick}
              onSelectOrigin={handleSelectOrigin}
              onSelectDestination={handleSelectDestination}
              onSwap={handleSwap}
              onRequestLocation={handleRequestLocation}
            />
          </main>

          {/* Optional Nearby Stops Section inside Search Stage */}
          {overlayMode !== 'none' && (
            <section className="rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_14px_40px_rgba(15,23,42,0.07)] backdrop-blur-xl sm:p-5">
              <NearbyStops
                mode={overlayMode}
                inspectedStop={inspectedStop}
                inspectedNearbyMeta={inspectedNearbyMeta}
                inspectedStopRoutes={inspectedStopRoutes}
                inspectedUpcomingDepartures={inspectedUpcomingDepartures}
                departureTimeLabel={
                  inspectedStopDetail?.departureTimeLabel ?? nearbyTimeLabel ?? scheduleLabel
                }
                isLoadingStopDetail={isLoadingStopDetail}
                nearbyStops={nearbyStops}
                isLoadingNearby={isLoadingNearby}
                nearbyError={nearbyError}
                nearbyNotice={nearbyNotice}
                originStopId={origin?.stopId ?? null}
                destinationStopId={destination?.stopId ?? null}
                onRetryNearby={() => {
                  const anchor = userLocation ?? BENGALURU_FALLBACK_POINT;
                  void loadNearbyViaApi(anchor, nearbyNotice);
                }}
                onInspectStop={(id) => handleMapSelectStop(id)}
                onBackToNearby={() => {
                  setInspectedStopId(null);
                  setOverlayMode('nearby');
                }}
                onSetOrigin={(stopId) => setEndpointFromStopId(stopId, 'origin')}
                onSetDestination={(stopId) => setEndpointFromStopId(stopId, 'destination')}
                onClose={() => {
                  setOverlayMode('none');
                  setInspectedStopId(null);
                }}
              />
            </section>
          )}

          <footer className="flex items-center justify-center px-2 pt-1 text-[11px] text-slate-400">
            <span>Bengaluru BMTC &amp; Namma Metro · Public Transit First</span>
          </footer>
        </div>
      </div>
    );
  }

  // STAGE 2: Animated Map Reveal + Route Options / Co-Pilot Navigation
  return (
    <div className="relative h-screen h-dvh w-screen overflow-hidden bg-slate-100 text-slate-900">
      {/* Animated Full-Bleed Map — shows ONLY active journey stops/stations */}
      <div className="animate-map-reveal absolute inset-0 z-0 isolate">
        <TransitMap
          selectedOption={selectedOption}
          originStopId={origin?.stopId ?? searchResult?.originStop?.id ?? null}
          destinationStopId={
            destination?.stopId ?? searchResult?.destinationStop?.id ?? null
          }
          originPoint={!origin?.stopId ? origin?.point ?? null : null}
          destinationPoint={!destination?.stopId ? destination?.point ?? null : null}
          originLabel={origin?.label ?? null}
          destinationLabel={destination?.label ?? null}
          inspectedStop={inspectedStop}
          nearbyStopsToShow={
            overlayMode === 'nearby' ? nearbyStops.map((n) => n.stop) : []
          }
          userLocation={userLocation}
          activeLegIndex={isNavigating ? activeLegIndex : undefined}
          onSelectStop={handleMapSelectStop}
          pickMode={pickRole}
          onPickCoordinate={handlePickCoordinate}
        />
      </div>

      {/* Interactive Pin Picker Banner when dropping a custom pin */}
      {pickRole && (
        <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 z-[1100] flex -translate-x-1/2 items-center gap-3 rounded-full border border-slate-200/90 bg-white/95 px-4 py-2 shadow-[0_8px_32px_rgba(15,23,42,0.14)] backdrop-blur-xl">
          <span className="text-xs font-semibold text-slate-900">
            Tap anywhere in Bengaluru to set{' '}
            {pickRole === 'origin' ? 'Origin' : 'Destination'}
          </span>
          <button
            type="button"
            onClick={() => {
              setPickRole(null);
              if (!hasValidPair) setViewStage('search');
            }}
            className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Floating Glassmorphic Command Panel (Desktop top-left 400px | Mobile bottom sheet) */}
      {!pickRole && (
      <aside
        aria-label="Route results and navigation"
        className={cn(
          'animate-panel-enter fixed inset-x-0 bottom-0 z-[1000] flex flex-col border border-slate-200/80 bg-white/92 shadow-[0_8px_32px_rgba(15,23,42,0.10)] backdrop-blur-xl transition-[max-height] duration-200 ease-out pb-[env(safe-area-inset-bottom)]',
          'rounded-t-3xl lg:inset-x-auto lg:top-4 lg:bottom-auto lg:left-4 lg:w-[400px] lg:rounded-2xl lg:max-h-[calc(100vh-2rem)] lg:pb-0',
          mobileSheetExpanded ? 'max-h-[76dvh]' : 'max-h-[152px] lg:max-h-[calc(100vh-2rem)]',
        )}
      >
        {/* Mobile Grabber Toggle */}
        <button
          type="button"
          onClick={() => setMobileSheetExpanded((prev) => !prev)}
          aria-label={mobileSheetExpanded ? 'Minimize route panel' : 'Expand route panel'}
          className="flex w-full shrink-0 items-center justify-center pt-2 pb-1 lg:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300" />
          <span className="sr-only">
            {mobileSheetExpanded ? 'Collapse sheet' : 'Expand sheet'}
          </span>
        </button>

        {/* Compact Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-1.5 pb-2.5 lg:pt-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleBackToSearch}
              aria-label="Back to search"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>

            <div className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white">
                <Navigation className="h-3 w-3" aria-hidden="true" />
              </span>
              <span className="truncate text-[14px] font-bold tracking-tight text-slate-900">
                BLRGo
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              title="New search"
              aria-label="New search"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleToggleNearby}
              aria-pressed={overlayMode === 'nearby'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tracking-tight transition-all',
                overlayMode === 'nearby'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200/90 bg-white/85 text-slate-700 hover:border-slate-300 hover:bg-white',
              )}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nearby</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheetExpanded((prev) => !prev)}
              aria-label={mobileSheetExpanded ? 'Collapse sheet' : 'Expand sheet'}
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              {mobileSheetExpanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Panel Body */}
        <div className="panel-scroll flex-1 space-y-3 overflow-y-auto px-4 pb-4">
          {!isNavigating && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleBackToSearch}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 text-left transition-colors hover:bg-slate-100/80"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {origin?.label ?? 'Origin'} → {destination?.label ?? 'Destination'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tap to change places, landmarks, or swap
                  </p>
                </div>
                <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Depart</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={departureTime === null}
                    onClick={() => {
                      setDepartureTime(null);
                      if (hasValidPair) {
                        triggerPlan(origin, destination, userLocation, filter, null);
                      }
                    }}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors',
                      departureTime === null
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900',
                    )}
                  >
                    Now
                  </button>
                  <input
                    type="time"
                    aria-label="Adjust departure time"
                    value={departureTime ?? ''}
                    onChange={(e) => {
                      const next = e.target.value ? e.target.value : null;
                      setDepartureTime(next);
                      if (hasValidPair) {
                        triggerPlan(origin, destination, userLocation, filter, next);
                      }
                    }}
                    className="h-6 rounded-md border border-slate-200 bg-white px-1.5 text-[11px] font-semibold text-slate-800 tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  />
                </div>
              </div>
            </div>
          )}

          {overlayMode !== 'none' ? (
            <NearbyStops
              mode={overlayMode}
              inspectedStop={inspectedStop}
              inspectedNearbyMeta={inspectedNearbyMeta}
              inspectedStopRoutes={inspectedStopRoutes}
              inspectedUpcomingDepartures={inspectedUpcomingDepartures}
              departureTimeLabel={
                inspectedStopDetail?.departureTimeLabel ?? nearbyTimeLabel ?? scheduleLabel
              }
              isLoadingStopDetail={isLoadingStopDetail}
              nearbyStops={nearbyStops}
              isLoadingNearby={isLoadingNearby}
              nearbyError={nearbyError}
              nearbyNotice={nearbyNotice}
              originStopId={origin?.stopId ?? null}
              destinationStopId={destination?.stopId ?? null}
              onRetryNearby={() => {
                const anchor = userLocation ?? BENGALURU_FALLBACK_POINT;
                void loadNearbyViaApi(anchor, nearbyNotice);
              }}
              onInspectStop={(id) => handleMapSelectStop(id)}
              onBackToNearby={() => {
                setInspectedStopId(null);
                setOverlayMode('nearby');
              }}
              onSetOrigin={(stopId) => setEndpointFromStopId(stopId, 'origin')}
              onSetDestination={(stopId) => setEndpointFromStopId(stopId, 'destination')}
              onClose={() => {
                setOverlayMode('none');
                setInspectedStopId(null);
              }}
            />
          ) : isNavigating && selectedOption ? (
            <CoPilotGuide
              key={selectedOption.id}
              option={selectedOption}
              activeLegIndex={activeLegIndex}
              isRerouting={isRerouting}
              rerouteNotice={rerouteNotice}
              rerouteError={rerouteError}
              onSelectLeg={(idx) => setActiveLegIndex(idx)}
              onMissedBusReroute={handleMissedBusReroute}
              onBackToRoutes={() => {
                setIsNavigating(false);
                setActiveLegIndex(0);
              }}
            />
          ) : (
            hasValidPair && (
              <RouteComparisonCards
                searchResult={searchResult}
                filter={filter}
                selectedOptionId={selectedOption?.id ?? null}
                isLoading={isPlanning}
                errorMessage={planError}
                departureTimeLabel={scheduleLabel}
                departureMins={departureMinsVal}
                dataSource={dataSource}
                originPoint={origin?.point ?? null}
                destinationPoint={destination?.point ?? null}
                originLabel={origin?.label ?? null}
                destinationLabel={destination?.label ?? null}
                onRetry={() => triggerPlan(origin, destination, userLocation, filter)}
                onChangeFilter={(next) => {
                  setFilter(next);
                  setRerouteNotice(null);
                  triggerPlan(origin, destination, userLocation, next);
                }}
                onSelectOption={handleSelectOption}
              />
            )
          )}
        </div>
      </aside>
      )}
    </div>
  );
}
