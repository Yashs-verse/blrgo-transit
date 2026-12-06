'use client';

import dynamic from 'next/dynamic';
import { MapPin } from 'lucide-react';
import type { JourneyOption, LatLngPoint, Stop } from '@/types/transit';

export interface TransitMapProps {
  stops: Stop[];
  selectedOption: JourneyOption | null;
  originStopId: string | null;
  destinationStopId: string | null;
  userLocation: LatLngPoint | null;
  activeLegIndex?: number;
  onSelectStop?: (stopId: string) => void;
}

function MapLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Bengaluru transit map"
      className="relative flex min-h-[360px] h-full w-full items-center justify-center overflow-hidden bg-[#F8FAFC] p-6"
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/80 px-6 py-5 text-center shadow-sm backdrop-blur-md">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F766E]/10 text-[#0F766E]">
          <MapPin className="h-5 w-5 animate-pulse" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">
            Loading Bengaluru corridor map
          </p>
          <p className="text-xs text-slate-600">
            Preparing BMTC bus &amp; Namma Metro stop pins...
          </p>
        </div>
      </div>
    </div>
  );
}

const TransitMapInner = dynamic(() => import('./TransitMapInner'), {
  ssr: false,
  loading: () => <MapLoadingFallback />,
});

/**
 * Client-only wrapper loading the OpenStreetMap + Leaflet corridor map without SSR.
 */
export function TransitMap(props: TransitMapProps) {
  return <TransitMapInner {...props} />;
}

export default TransitMap;
