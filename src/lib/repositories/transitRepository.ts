import type { TransitNetwork } from '@/types/transit';
import { localTransitRepo } from './localTransitRepo';

/**
 * Async transit catalog repository boundary.
 * Phase 1 resolves via `localTransitRepo`; Phase 2 swaps in `supabaseTransitRepo`.
 */
export interface TransitRepository {
  getNetwork(): Promise<TransitNetwork>;
}

/**
 * Server- and client-safe entry point for loading the normalized Bengaluru corridor network.
 */
export async function getTransitNetwork(
  repo: TransitRepository = localTransitRepo,
): Promise<TransitNetwork> {
  return repo.getNetwork();
}
