import { cacheLife } from 'next/cache';
import { CommuterShell } from '@/components/CommuterShell';
import { getTransitNetwork } from '@/lib/repositories/transitRepository';

export default async function HomePage() {
  'use cache';
  cacheLife('hours');

  const network = await getTransitNetwork();

  return <CommuterShell initialNetwork={network} />;
}
