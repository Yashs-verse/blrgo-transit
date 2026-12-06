'use client';

import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Check,
  Footprints,
  MapPin,
  RefreshCw,
  Route as RouteIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { CoPilotStep, JourneyOption } from '@/types/transit';

export interface CoPilotGuideProps {
  option: JourneyOption;
  steps: CoPilotStep[];
  activeLegIndex: number;
  completedStepIds: string[];
  rerouteNotice: string | null;
  onToggleStepComplete: (stepId: string) => void;
  onSelectLeg: (legIndex: number) => void;
  onMissedBusReroute: (currentStopId: string, missedRouteId: string) => void;
  onBackToRoutes: () => void;
}

function getStepBadgeClasses(step: CoPilotStep): string {
  if (step.mode === 'bus') {
    return 'bg-[#EFF6FF] text-[#1D4ED8] border-blue-200/80';
  }
  if (step.mode === 'metro') {
    if (step.colorHex.toLowerCase() === '#7c3aed') {
      return 'bg-[#F5F3FF] text-[#6D28D9] border-purple-200/80';
    }
    return 'bg-[#F0FDF4] text-[#15803D] border-green-200/80';
  }
  if (step.mode === 'connector') {
    return 'bg-[#FFFBEB] text-[#B45309] border-amber-200/80';
  }
  return 'bg-[#F1F5F9] text-[#334155] border-slate-200/80';
}

export function CoPilotGuide({
  option,
  steps,
  activeLegIndex,
  completedStepIds,
  rerouteNotice,
  onToggleStepComplete,
  onSelectLeg,
  onMissedBusReroute,
  onBackToRoutes,
}: CoPilotGuideProps) {
  const completedSet = new Set(completedStepIds);
  const completedCount = steps.filter((step) => completedSet.has(step.id)).length;

  // Identify the active transit leg (or first transit leg with a routeId) for one-tap rerouting
  const activeLeg = option.legs[activeLegIndex];
  const reroutableLeg =
    (activeLeg?.routeId && activeLeg.fromStopId ? activeLeg : null) ??
    option.legs.find((leg) => Boolean(leg.routeId && leg.fromStopId)) ??
    null;

  return (
    <div className="space-y-6">
      {/* Co-Pilot Summary Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/92 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[12px] font-semibold text-[#0F766E]">
              <RouteIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Active Co-Pilot Trip
            </span>
            <h2 className="mt-1.5 text-[20px] font-semibold leading-[1.2] text-slate-900 break-words">
              {option.title}
            </h2>
          </div>

          <div className="shrink-0 text-right font-mono tabular-nums">
            <div className="text-[20px] font-semibold text-slate-900">
              ₹{option.totalFareInr}
            </div>
            <div className="text-[12px] font-semibold text-slate-600">
              {option.totalDurationMins} min · {completedCount}/{steps.length} done
            </div>
          </div>
        </div>

        {/* Missed Bus / Stuck? Reroute Helper */}
        {reroutableLeg?.fromStopId && reroutableLeg.routeId && (
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() =>
                onMissedBusReroute(
                  reroutableLeg.fromStopId as string,
                  reroutableLeg.routeId as string,
                )
              }
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-4 py-2 text-[16px] font-semibold text-[#DC2626] transition-colors hover:bg-red-100/80 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Missed Bus / Stuck? Reroute from {reroutableLeg.fromName}
              </span>
            </button>
          </div>
        )}

        {rerouteNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/80 p-3 text-[16px] font-normal leading-[1.5] text-slate-800"
          >
            <AlertTriangle
              className="mt-1 h-4 w-4 shrink-0 text-[#DC2626]"
              aria-hidden="true"
            />
            <span>{rerouteNotice}</span>
          </div>
        )}
      </section>

      {/* Stop-by-Stop Checklist */}
      <section aria-label="Step-by-step transit checklist" className="space-y-3">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-600">
          Tap any step to focus that leg on the map
        </p>

        <ol className="space-y-3">
          {steps.map((step, index) => {
            const isCompleted = completedSet.has(step.id);
            const isActiveLeg = step.legIndex === activeLegIndex;
            const isCountdown = step.kind === 'countdown';
            const isTransfer = step.kind === 'transfer';

            return (
              <li
                key={step.id}
                className={cn(
                  'rounded-2xl border bg-white/92 p-4 shadow-sm transition-all',
                  isActiveLeg
                    ? 'border-[#0F766E] ring-2 ring-[#0F766E]'
                    : 'border-slate-200/80',
                  isCompleted && 'bg-slate-50/90',
                )}
              >
                <div className="flex items-start gap-3">
                  {/* 44px Touch-Target Checkmark */}
                  <button
                    type="button"
                    onClick={() => onToggleStepComplete(step.id)}
                    aria-pressed={isCompleted}
                    aria-label={
                      isCompleted
                        ? `Mark step ${index + 1} (${step.title}) as not completed`
                        : `Mark step ${index + 1} (${step.title}) as completed`
                    }
                    className={cn(
                      'flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E]',
                      isCompleted
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-slate-300 bg-white text-slate-400 hover:border-[#0F766E] hover:text-[#0F766E]',
                    )}
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                  </button>

                  {/* Step Body — clicking pans/highlights leg on map */}
                  <button
                    type="button"
                    onClick={() => onSelectLeg(step.legIndex)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[12px] font-semibold text-slate-500 tabular-nums">
                        Step {index + 1}
                      </span>

                      {step.routeCode && (
                        <span
                          className={cn(
                            'rounded-lg border px-2 py-0.5 font-mono text-[12px] font-semibold tabular-nums',
                            getStepBadgeClasses(step),
                          )}
                        >
                          {step.routeCode}
                        </span>
                      )}

                      {step.durationMins !== undefined && step.durationMins > 0 && (
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[12px] font-semibold text-slate-600 tabular-nums">
                          {step.durationMins} min
                        </span>
                      )}

                      {isCountdown && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[12px] font-semibold text-[#B45309]">
                          <BellRing className="h-3 w-3" aria-hidden="true" />
                          2 stops before alighting
                        </span>
                      )}

                      {isTransfer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[12px] font-semibold text-[#334155]">
                          <Footprints className="h-3 w-3" aria-hidden="true" />
                          Hub Interchange
                        </span>
                      )}
                    </div>

                    <h3
                      className={cn(
                        'mt-1.5 text-[20px] font-semibold leading-[1.2] break-words',
                        isCompleted ? 'text-slate-500 line-through' : 'text-slate-900',
                      )}
                    >
                      {step.title}
                    </h3>

                    <p className="mt-1.5 text-[16px] font-normal leading-[1.5] text-slate-700 break-words">
                      {step.instruction}
                    </p>

                    {step.landmark && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[12px] font-semibold leading-[1.35] text-slate-600 break-words">
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]"
                          aria-hidden="true"
                        />
                        <span>Landmark: {step.landmark}</span>
                      </p>
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Bottom Back Action */}
      <div>
        <button
          type="button"
          onClick={onBackToRoutes}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/92 px-4 py-2.5 text-[16px] font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#0F766E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Compare All Route Options</span>
        </button>
      </div>
    </div>
  );
}
