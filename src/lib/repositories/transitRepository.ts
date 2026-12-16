import { buildTransitGraph, type TransitGraph } from '@/lib/routingEngine';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { supabaseTransitRepo } from '@/lib/supabaseTransitRepo';
import type { TransitNetwork } from '@/types/transit';
import { localTransitRepo } from './localTransitRepo';

/**
 * Async transit catalog repository boundary.
 */
export interface TransitRepository {
  getNetwork(): Promise<TransitNetwork>;
}

export type TransitNetworkSource = 'supabase' | 'local';

let loggedMode: 'supabase' | 'local-fallback' | null = null;
let cachedGraph: TransitGraph | null = null;
let cachedGraphNetworkRef: TransitNetwork | null = null;

function logRepositoryModeOnce(
  mode: 'supabase' | 'local-fallback',
  message: string,
): void {
  if (loggedMode === mode || process.env.NODE_ENV === 'test') {
    return;
  }
  loggedMode = mode;
  console.info(message);
}

/**
 * Loads the normalized Bengaluru network along with the active data source.
 * Uses Supabase when it holds a populated catalog (>= 100 stops for full-city coverage),
 * otherwise serves the full BMTC + BMRCL city-wide catalog from `localTransitRepo`.
 */
export async function getTransitNetworkWithSource(
  repo?: TransitRepository,
): Promise<{ network: TransitNetwork; source: TransitNetworkSource }> {
  if (repo) {
    const network = await repo.getNetwork();
    return {
      network,
      source: repo === supabaseTransitRepo ? 'supabase' : 'local',
    };
  }

  if (process.env.NODE_ENV !== 'test' && isSupabaseConfigured()) {
    try {
      const network = await supabaseTransitRepo.getNetwork();
      if (network.stops.length >= 100) {
        logRepositoryModeOnce(
          'supabase',
          '[transitRepository] Using Supabase transit repository',
        );
        return { network, source: 'supabase' };
      }
      logRepositoryModeOnce(
        'local-fallback',
        '[transitRepository] Supabase catalog holds partial corridor seed — using full Bengaluru GTFS catalog',
      );
      const localNetwork = await localTransitRepo.getNetwork();
      return { network: localNetwork, source: 'local' };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(
        `[transitRepository] Supabase query failed — falling back to localTransitRepo: ${reason}`,
      );
      const network = await localTransitRepo.getNetwork();
      return { network, source: 'local' };
    }
  }

  logRepositoryModeOnce(
    'local-fallback',
    '[transitRepository] Using full Bengaluru GTFS localTransitRepo',
  );
  const network = await localTransitRepo.getNetwork();
  return { network, source: 'local' };
}

/**
 * Server- and client-safe entry point for loading the normalized Bengaluru network.
 */
export async function getTransitNetwork(
  repo?: TransitRepository,
): Promise<TransitNetwork> {
  const { network } = await getTransitNetworkWithSource(repo);
  return network;
}

/**
 * Returns a memoized spatial + RAPTOR-ready `TransitGraph` for fast API route handling.
 */
export async function getTransitGraph(): Promise<TransitGraph> {
  const network = await getTransitNetwork();
  if (cachedGraph && cachedGraphNetworkRef === network) {
    return cachedGraph;
  }
  cachedGraph = buildTransitGraph(network);
  cachedGraphNetworkRef = network;
  return cachedGraph;
}
