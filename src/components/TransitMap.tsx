'use client';

import dynamic from 'next/dynamic';
import { MapPin } from 'lucide-react';
import type { JourneyOption, LatLngPoint, Stop } from '@/types/transit';

export interface TransitMapProps {
  selectedOption: JourneyOption | null;
  originStopId: string | null;
  destinationStopId: string | null;
  originPoint?: LatLngPoint | null;
  destinationPoint?: LatLngPoint | null;
  originLabel?: string | null;
  destinationLabel?: string | null;
  inspectedStop: Stop | null;
  nearbyStopsToShow?: Stop[];
  userLocation: LatLngPoint | null;
  activeLegIndex?: number;
  onSelectStop?: (stopId: string) => void;
  pickMode?: 'origin' | 'destination' | null;
  onPickCoordinate?: (point: LatLngPoint) => void;
}

function MapLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Bengaluru route view"
      className="relative flex h-full w-full items-center justify-center bg-[#F1F5F9]"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-3.5 shadow-[0_8px_32px_rgba(15,23,42,0.08)] backdrop-blur-xl">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/5 text-slate-800">
          <MapPin className="h-4 w-4 animate-pulse" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold tracking-tight text-slate-900">
            Rendering live route
          </p>
          <p className="text-xs text-slate-500">BLRGo Bengaluru</p>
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
 * Client-only wrapper loading the OpenStreetMap + Leaflet map without SSR.
 */
export function TransitMap(props: TransitMapProps) {
  return <TransitMapInner {...props} />;
}

export default TransitMap;
