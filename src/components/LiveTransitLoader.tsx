'use client';

import type { TransitNetwork } from '@/types/transit';
import { CommuterShell } from './CommuterShell';

export interface LiveTransitLoaderProps {
  initialNetwork: TransitNetwork;
}

/**
 * Renders the map-first commuter shell immediately with initial Bengaluru hubs
 * while all search, geocoding, viewport stops, planning, and rerouting stream from `/api/*`.
 */
export function LiveTransitLoader({ initialNetwork }: LiveTransitLoaderProps) {
  return <CommuterShell initialNetwork={initialNetwork} />;
}
