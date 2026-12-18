'use client';

import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Share2,
  TrainFront,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { trackMonetizationEventClient } from '@/lib/monetize';
import { buildCommuterAppLinks } from '@/lib/rideLinks';
import type { JourneyLeg, JourneyOption } from '@/types/transit';

export interface CoPilotGuideProps {
  option: JourneyOption;
  activeLegIndex: number;
  isRerouting: boolean;
  rerouteNotice: string | null;
  rerouteError: string | null;
  onSelectLeg: (legIndex: number) => void;
  onMissedBusReroute: (currentStopId: string, missedRouteId: string) => void;
  onBackToRoutes: () => void;
}

function getTrackColor(leg: JourneyLeg): string {
  if (leg.mode === 'bus') return 'bg-blue-600';
  if (leg.mode === 'metro') {
    if (leg.serviceTier === 'metro_purple' || leg.colorHex.toLowerCase() === '#7c3aed') {
      return 'bg-purple-600';
    }
    if (leg.serviceTier === 'metro_yellow' || leg.colorHex.toLowerCase() === '#ca8a04') {
      return 'bg-amber-600';
    }
    if (leg.serviceTier === 'metro_pink' || leg.colorHex.toLowerCase() === '#db2777') {
      return 'bg-pink-600';
    }
    return 'bg-emerald-600';
  }
  if (leg.mode === 'connector') return 'bg-orange-500';
  return 'bg-slate-400';
}

function getLegPillClasses(leg: JourneyLeg): string {
  if (leg.mode === 'bus') return 'bg-blue-50 text-blue-700 border-blue-200/80';
  if (leg.mode === 'metro') {
    if (leg.serviceTier === 'metro_purple' || leg.colorHex.toLowerCase() === '#7c3aed') {
      return 'bg-purple-50 text-purple-700 border-purple-200/80';
    }
    if (leg.serviceTier === 'metro_yellow' || leg.colorHex.toLowerCase() === '#ca8a04') {
      return 'bg-amber-50 text-amber-800 border-amber-300/80';
    }
    if (leg.serviceTier === 'metro_pink' || leg.colorHex.toLowerCase() === '#db2777') {
      return 'bg-pink-50 text-pink-700 border-pink-200/80';
    }
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
  }
  if (leg.mode === 'connector') return 'bg-orange-50 text-orange-700 border-orange-200/80';
  return 'bg-slate-100 text-slate-700 border-slate-200/80';
}

function getAlightingCue(leg: JourneyLeg): string | null {
  if (leg.mode !== 'bus' && leg.mode !== 'metro') return null;
  if (leg.intermediateStops.length >= 2) {
    const preStop = leg.intermediateStops[leg.intermediateStops.length - 2];
    return `2 stops before exit: Watch for ${preStop.name}`;
  }
  if (leg.intermediateStops.length === 1) {
    return `1 stop before exit: After ${leg.intermediateStops[0].name}`;
  }
  return `Next stop is ${leg.toName}`;
}

export function CoPilotGuide({
  option,
  activeLegIndex,
  isRerouting,
  rerouteNotice,
  rerouteError,
  onSelectLeg,
  onMissedBusReroute,
  onBackToRoutes,
}: CoPilotGuideProps) {
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [sharedCopied, setSharedCopied] = useState(false);

  const activeLeg = option.legs[activeLegIndex];
  const reroutableLeg =
    (activeLeg?.routeId && activeLeg.fromStopId ? activeLeg : null) ??
    option.legs.find((leg) => Boolean(leg.routeId && leg.fromStopId)) ??
    null;

  const toggleStops = (idx: number) => {
    setExpandedLegs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleStepComplete = (idx: number) => {
    setCompletedSteps((prev) => {
      const nextDone = !prev[idx];
      const updated = { ...prev, [idx]: nextDone };
      if (nextDone && idx + 1 < option.legs.length) {
        onSelectLeg(idx + 1);
      }
      return updated;
    });
  };

  const completedCount = option.legs.filter((_, i) => Boolean(completedSteps[i])).length;
  const progressPct =
    option.legs.length > 0
      ? Math.round((completedCount / option.legs.length) * 100)
      : 0;

  const handleShareTrip = () => {
    const legLine = option.legs
      .map((l) =>
        l.mode === 'walk'
          ? `Walk ${l.durationMins}m`
          : l.mode === 'connector'
            ? `${l.providerName ?? 'Ride'} ${l.durationMins}m`
            : `${l.routeCode ?? l.mode} (${l.fromName} → ${l.toName})`,
      )
      .join(' › ');
    const text = `BLRGo Trip: ${option.title}\nTime: ${option.totalDurationMins} min · Fare: ₹${option.totalFareInr}${option.departAtLabel ? ` · Departs ${option.departAtLabel}` : ''}\nRoute: ${legLine}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      void navigator.share({ title: 'BLRGo Journey Plan', text }).catch(() => {});
      return;
    }
    void navigator.clipboard?.writeText(text);
    setSharedCopied(true);
    setTimeout(() => setSharedCopied(false), 1800);
  };

  return (
    <div className="space-y-3.5">
      {/* Header: Back arrow + Journey Summary */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <button
            type="button"
            onClick={onBackToRoutes}
            className="inline-flex items-center gap-1.5 rounded-lg py-0.5 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All routes</span>
          </button>

          <h2 className="truncate text-[15px] font-bold tracking-tight text-slate-900">
            {option.title}
          </h2>
          {option.departAtLabel && option.arriveAtLabel && (
            <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
              <Clock className="h-3 w-3 text-emerald-700" aria-hidden="true" />
              <span>
                {option.departAtLabel} → {option.arriveAtLabel}
                {option.serviceStatus === 'after_hours'
                  ? ' · After hours (first morning service)'
                  : option.serviceStatus === 'last_bus'
                    ? ' · Last trips today'
                    : ''}
              </span>
            </p>
          )}
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <p className="text-[16px] font-bold tracking-tight text-slate-900">
            {option.totalDurationMins} min
          </p>
          <p className="text-xs font-semibold text-slate-500">
            ₹{option.totalFareInr}
            {option.savingsVsCabInr > 0 && option.tier !== 'fallback'
              ? ` · Save ₹${option.savingsVsCabInr}`
              : ''}
          </p>
          <button
            type="button"
            onClick={handleShareTrip}
            className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
          >
            {sharedCopied ? (
              <Check className="h-2.5 w-2.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Share2 className="h-2.5 w-2.5" aria-hidden="true" />
            )}
            <span>{sharedCopied ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Live Journey Step Checklist Progress */}
      <div className="space-y-1 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 tabular-nums">
          <span>
            Co-Pilot Progress ({completedCount} of {option.legs.length} steps)
          </span>
          <span className="text-emerald-700">{progressPct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="relative h-full rounded-full bg-emerald-600 transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {rerouteNotice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900"
        >
          <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{rerouteNotice}</span>
        </div>
      )}

      {rerouteError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{rerouteError}</span>
        </div>
      )}

      {/* Vertical Timeline */}
      <ol aria-label="Turn-by-turn journey steps" className="space-y-1">
        {option.legs.map((leg, index) => {
          const isActive = index === activeLegIndex;
          const isTransit = leg.mode === 'bus' || leg.mode === 'metro';
          const isConnector = leg.mode === 'connector';
          const isWalk = leg.mode === 'walk';
          const isExpanded = Boolean(expandedLegs[index]);
          const stopCount = leg.stopCount ?? leg.intermediateStops.length + 1;
          const landmarkTip = leg.landmarkCue;
          const alightingCue = getAlightingCue(leg);

          return (
            <li
              key={`${option.id}-step-${index}`}
              style={{ animationDelay: `${index * 60}ms` }}
              className={cn(
                'blrgo-route-card relative rounded-xl border p-3 transition-all',
                isActive
                  ? 'border-slate-300 bg-white shadow-xs'
                  : 'border-transparent bg-transparent hover:bg-slate-50/80',
              )}
            >
              <div className="flex items-stretch gap-3">
                {/* Mode-colored vertical timeline track */}
                <div
                  aria-hidden="true"
                  className="flex w-5 shrink-0 flex-col items-center pt-0.5"
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full text-white shadow-xs',
                      getTrackColor(leg),
                    )}
                  >
                    {leg.mode === 'bus' && <Bus className="h-3 w-3" />}
                    {leg.mode === 'metro' && <TrainFront className="h-3 w-3" />}
                    {leg.mode === 'walk' && <Footprints className="h-3 w-3" />}
                    {leg.mode === 'connector' && <Navigation className="h-3 w-3" />}
                  </span>

                  {index < option.legs.length - 1 && (
                    <span
                      className={cn(
                        'my-1 w-0.5 flex-1 rounded-full',
                        isWalk
                          ? 'border-l-2 border-dotted border-slate-300 bg-transparent'
                          : isConnector
                            ? 'border-l-2 border-dashed border-orange-400 bg-transparent'
                            : getTrackColor(leg),
                      )}
                    />
                  )}
                </div>

                {/* Leg Details */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectLeg(index)}
                    className="w-full text-left focus-visible:outline-2 focus-visible:outline-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight',
                            getLegPillClasses(leg),
                          )}
                        >
                          {leg.mode === 'bus'
                            ? `BMTC ${leg.routeCode ?? ''}`.trim()
                            : leg.mode === 'metro'
                              ? leg.routeCode ?? 'Metro'
                              : leg.mode === 'connector'
                                ? leg.providerName ?? 'Connector'
                                : 'Walk'}
                        </span>

                        {leg.headwayMins && (
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            Every {leg.headwayMins} min
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 text-xs font-semibold text-slate-700 tabular-nums">
                        {leg.durationMins} min
                        {leg.fareInr > 0 ? ` · ₹${leg.fareInr}` : ''}
                      </span>
                    </div>

                    <p className="mt-1 text-[13px] font-semibold tracking-tight text-slate-900">
                      {leg.fromName} → {leg.toName}
                    </p>

                    {(leg.departAtLabel || (leg.nextDepartures && leg.nextDepartures.length > 0)) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                        {leg.departAtLabel && leg.arriveAtLabel && (
                          <span className="font-semibold text-emerald-800">
                            {leg.departAtLabel} → {leg.arriveAtLabel}
                          </span>
                        )}
                        {isTransit && typeof leg.waitMins === 'number' && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {leg.serviceStatus === 'after_hours'
                              ? 'Next morning'
                              : leg.waitMins === 0
                                ? 'Departing now'
                                : `Wait ${leg.waitMins}m`}
                          </span>
                        )}
                        {isTransit && leg.nextDepartures && leg.nextDepartures.length > 1 && (
                          <span className="text-[10px] text-slate-500">
                            Next: {leg.nextDepartures.slice(1).join(', ')}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {leg.instruction}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleStepComplete(index)}
                      aria-pressed={Boolean(completedSteps[index])}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition-all duration-200 active:scale-95',
                        completedSteps[index]
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          'h-3 w-3',
                          completedSteps[index] && 'blrgo-check-pop text-emerald-600',
                        )}
                        aria-hidden="true"
                      />
                      <span>{completedSteps[index] ? 'Step Done' : 'Mark step done'}</span>
                    </button>
                  </div>

                  {(landmarkTip || alightingCue) && (
                    <div className="space-y-1 rounded-lg bg-slate-50/90 px-2.5 py-1.5 text-[11px] text-slate-600">
                      {landmarkTip && (
                        <p className="flex items-start gap-1.5">
                          <MapPin
                            className="mt-0.5 h-3 w-3 shrink-0 text-emerald-700"
                            aria-hidden="true"
                          />
                          <span>{landmarkTip}</span>
                        </p>
                      )}
                      {alightingCue && (
                        <p className="font-medium text-amber-800">{alightingCue}</p>
                      )}
                    </div>
                  )}

                  {isTransit && (
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleStops(index)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                      >
                        <ChevronDown
                          className={cn(
                            'h-3 w-3 transition-transform',
                            isExpanded && 'rotate-180',
                          )}
                          aria-hidden="true"
                        />
                        <span className="tabular-nums">
                          {stopCount} {stopCount === 1 ? 'stop' : 'stops'}
                          {leg.intermediateStops.length > 0
                            ? isExpanded
                              ? ' · Hide stops'
                              : ' · View stops'
                            : ''}
                        </span>
                      </button>

                      {isExpanded && leg.intermediateStops.length > 0 && (
                        <ul className="mt-1.5 space-y-1 border-l border-slate-200 pl-2.5">
                          {leg.intermediateStops.map((stop) => (
                            <li key={stop.id} className="text-[11px] text-slate-600">
                              <span className="font-medium text-slate-800">
                                {stop.name}
                              </span>
                              <span className="text-slate-400"> — {stop.area}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {isConnector && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {buildCommuterAppLinks({
                        from: leg.fromLatLng,
                        to: leg.toLatLng,
                        fromLabel: leg.fromName,
                        toLabel: leg.toName,
                        mapsMode: 'driving',
                      }).map((app) => (
                        <a
                          key={app.id}
                          href={app.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            trackMonetizationEventClient({
                              eventType: 'click',
                              provider: app.id,
                              placement: 'copilot',
                              originLabel: leg.fromName,
                              destinationLabel: leg.toName,
                              estimatedFareInr: leg.fareInr,
                            })
                          }
                          className={cn(
                            'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                            app.accentClass,
                          )}
                        >
                          <span>{app.name}</span>
                          <ExternalLink className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {option.legs.length > 0 && (
        <div className="border-t border-slate-200/80 pt-3">
          <p className="text-[11px] font-semibold text-slate-600">
            Book or open direct pickup → drop
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {buildCommuterAppLinks({
              from: option.legs[0].fromLatLng,
              to: option.legs[option.legs.length - 1].toLatLng,
              fromLabel: option.legs[0].fromName,
              toLabel: option.legs[option.legs.length - 1].toName,
              mapsMode: option.tier === 'fallback' ? 'driving' : 'transit',
            }).map((app) => (
              <a
                key={app.id}
                href={app.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackMonetizationEventClient({
                    eventType: 'click',
                    provider: app.id,
                    placement: 'copilot',
                    originLabel: option.legs[0].fromName,
                    destinationLabel: option.legs[option.legs.length - 1].toName,
                    estimatedFareInr: option.directCabFareInr,
                  })
                }
                title={
                  app.prefillsRoute
                    ? `${app.name}: Opens directly with pickup & destination filled`
                    : `${app.name}: Opens app/site`
                }
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors',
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

      {reroutableLeg?.fromStopId && reroutableLeg.routeId && (
        <div className="border-t border-slate-200/80 pt-3">
          <button
            type="button"
            disabled={isRerouting}
            onClick={() =>
              onMissedBusReroute(
                reroutableLeg.fromStopId as string,
                reroutableLeg.routeId as string,
              )
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50/80 hover:text-rose-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', isRerouting && 'animate-spin')}
              aria-hidden="true"
            />
            <span>
              {isRerouting
                ? 'Finding next option...'
                : `Missed bus? Reroute from ${reroutableLeg.fromName}`}
            </span>
          </button>
        </div>
      )}

      {/* Official Bengaluru Commuter Helplines */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[10px] font-medium text-slate-500">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
          <Phone className="h-3 w-3" aria-hidden="true" />
          Transit Helplines
        </span>
        <div className="flex items-center gap-3 tabular-nums">
          <a href="tel:08022483777" className="hover:text-slate-900 hover:underline">
            BMTC: 080-22483777
          </a>
          <a href="tel:180042512345" className="hover:text-slate-900 hover:underline">
            Metro: 1800-425-12345
          </a>
        </div>
      </div>
    </div>
  );
}
