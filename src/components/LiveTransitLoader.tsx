'use client';

import { useEffect, useState } from 'react';
import { buildTransitNetworkFromApi } from '@/lib/apiClient';
import type { TransitNetwork } from '@/types/transit';
import { CommuterShell } from './CommuterShell';

export interface LiveTransitLoaderProps {
  initialNetwork: TransitNetwork;
}

/**
 * Renders the commuter shell immediately with the server-provided initial network,
 * then silently hydrates live `/api/stops` + `/api/routes` data on client mount.
 */
export function LiveTransitLoader({ initialNetwork }: LiveTransitLoaderProps) {
  const [network, setNetwork] = useState<TransitNetwork>(initialNetwork);

  useEffect(() => {
    let cancelled = false;

    buildTransitNetworkFromApi()
      .then((liveNetwork) => {
        if (!cancelled) {
          setNetwork(liveNetwork);
        }
      })
      .catch(() => {
        // Offline or API error: silently retain initialNetwork
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <CommuterShell initialNetwork={network} />;
}
