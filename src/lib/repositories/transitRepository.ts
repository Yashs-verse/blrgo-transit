import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { supabaseTransitRepo } from '@/lib/supabaseTransitRepo';
import type { TransitNetwork } from '@/types/transit';
import { localTransitRepo } from './localTransitRepo';

/**
 * Async transit catalog repository boundary.
 * Phase 1 resolves via `localTransitRepo`; Phase 2 uses `supabaseTransitRepo` when configured.
 */
export interface TransitRepository {
  getNetwork(): Promise<TransitNetwork>;
}

export type TransitNetworkSource = 'supabase' | 'local';

let loggedMode: 'supabase' | 'local-fallback' | null = null;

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
 * Loads the normalized Bengaluru corridor network along with the active data source.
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
    logRepositoryModeOnce(
      'supabase',
      '[transitRepository] Using Supabase transit repository',
    );
    try {
      const network = await supabaseTransitRepo.getNetwork();
      return { network, source: 'supabase' };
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
    '[transitRepository] Supabase env vars not configured — falling back to localTransitRepo',
  );
  const network = await localTransitRepo.getNetwork();
  return { network, source: 'local' };
}

/**
 * Server- and client-safe entry point for loading the normalized Bengaluru corridor network.
 */
export async function getTransitNetwork(
  repo?: TransitRepository,
): Promise<TransitNetwork> {
  const { network } = await getTransitNetworkWithSource(repo);
  return network;
}
