'use client';

import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  pickContextualSponsor,
  trackMonetizationEventClient,
} from '@/lib/monetize';

export interface SponsoredCommuterCardProps {
  originLabel?: string | null;
  destinationLabel?: string | null;
  departureMins?: number | null;
  uberHref?: string;
  olaHref?: string;
}

export function SponsoredCommuterCard({
  originLabel,
  destinationLabel,
  departureMins,
  uberHref,
  olaHref,
}: SponsoredCommuterCardProps) {
  const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();
  const adsenseSlot = process.env.NEXT_PUBLIC_ADSENSE_SLOT?.trim();

  const sponsor = pickContextualSponsor({
    originLabel,
    destinationLabel,
    departureMins,
    uberHref,
    olaHref,
  });

  const impressionKey = `${sponsor.id}:${originLabel ?? ''}:${destinationLabel ?? ''}`;
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (trackedRef.current === impressionKey) return;
    trackedRef.current = impressionKey;
    trackMonetizationEventClient({
      eventType: 'impression',
      provider: sponsor.provider,
      placement: 'sponsored_card',
      originLabel: originLabel ?? 'Bengaluru Origin',
      destinationLabel: destinationLabel ?? 'Bengaluru Destination',
    });
  }, [impressionKey, sponsor.provider, originLabel, destinationLabel]);

  const handleSponsorClick = () => {
    trackMonetizationEventClient({
      eventType: 'click',
      provider: sponsor.provider,
      placement: 'sponsored_card',
      originLabel: originLabel ?? 'Bengaluru Origin',
      destinationLabel: destinationLabel ?? 'Bengaluru Destination',
    });
  };

  if (adsenseClient && adsenseSlot) {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-white/90 p-2.5">
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-400">
          <span>Sponsored</span>
          <span>Ad</span>
        </div>
        <ins
          className="adsbygoogle block min-h-[64px] w-full"
          data-ad-client={adsenseClient}
          data-ad-slot={adsenseSlot}
          data-ad-format="fluid"
        />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-indigo-200/75 bg-gradient-to-br from-indigo-50/75 via-white to-slate-50/90 p-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
          <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
          <span>{sponsor.badge}</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Ad
        </span>
      </div>

      <p className="mt-2 text-xs font-bold tracking-tight text-slate-900">
        {sponsor.title}
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
        {sponsor.description}
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium text-slate-400">
          Bengaluru commuter partner
        </span>

        <a
          href={sponsor.href}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={handleSponsorClick}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800"
        >
          <span>{sponsor.ctaLabel}</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
