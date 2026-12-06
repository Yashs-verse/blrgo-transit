import { cacheLife } from 'next/cache';
import { LiveTransitLoader } from '@/components/LiveTransitLoader';
import { getTransitNetwork } from '@/lib/repositories/transitRepository';

export default async function HomePage() {
  'use cache';
  cacheLife('hours');

  const initialNetwork = await getTransitNetwork();

  return <LiveTransitLoader initialNetwork={initialNetwork} />;
}
