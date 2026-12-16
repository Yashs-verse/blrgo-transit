export type MonetizableProvider =
  | 'uber'
  | 'ola'
  | 'rapido'
  | 'namma_yatri'
  | 'google_directions'
  | 'sponsored_slot';

export type MonetizationEventType = 'click' | 'impression';

export interface MonetizationEvent {
  id: string;
  eventType: MonetizationEventType;
  provider: MonetizableProvider;
  placement: 'route_comparison' | 'copilot' | 'sponsored_card';
  originLabel: string;
  destinationLabel: string;
  estimatedFareInr?: number;
  projectedValueInr: number;
  timestampIso: string;
}

export interface PartnerBenchmark {
  provider: MonetizableProvider;
  label: string;
  model: string;
  benchmarkPayoutInr: number;
  assumedConversionRate: number;
  envVarName: string;
}

export const PARTNER_BENCHMARKS: PartnerBenchmark[] = [
  {
    provider: 'uber',
    label: 'Uber Ride Handoff',
    model: 'CPA / client_id attribution',
    benchmarkPayoutInr: 55,
    assumedConversionRate: 0.12,
    envVarName: 'NEXT_PUBLIC_UBER_CLIENT_ID',
  },
  {
    provider: 'rapido',
    label: 'Rapido Bike / Auto',
    model: 'CPI / CPA (Cuelinks / Admitad)',
    benchmarkPayoutInr: 32,
    assumedConversionRate: 0.14,
    envVarName: 'NEXT_PUBLIC_RAPIDO_AFFILIATE_URL',
  },
  {
    provider: 'ola',
    label: 'Ola Cab / Auto',
    model: 'CPA / UTM partner redirect',
    benchmarkPayoutInr: 26,
    assumedConversionRate: 0.11,
    envVarName: 'NEXT_PUBLIC_OLA_AFFILIATE_URL',
  },
  {
    provider: 'namma_yatri',
    label: 'Namma Yatri Auto',
    model: 'ONDC Mobility Referral',
    benchmarkPayoutInr: 15,
    assumedConversionRate: 0.10,
    envVarName: 'NEXT_PUBLIC_NAMMAYATRI_AFFILIATE_URL',
  },
  {
    provider: 'sponsored_slot',
    label: 'Local Bengaluru / AdSense Slot',
    model: 'CPC / CPM Native Sponsor',
    benchmarkPayoutInr: 4,
    assumedConversionRate: 1.0,
    envVarName: 'NEXT_PUBLIC_ADSENSE_CLIENT',
  },
];

export interface ContextualSponsor {
  id: string;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  provider: MonetizableProvider;
  cpcInr: number;
}

const LOCAL_LEDGER_KEY = 'blrgo_partner_ledger_v1';
const MAX_SERVER_EVENTS = 250;
const serverEvents: MonetizationEvent[] = [];

export function estimateEventProjectedValueInr(
  provider: MonetizableProvider,
  eventType: MonetizationEventType,
): number {
  if (eventType === 'impression') {
    // ~₹80 CPM benchmark -> ₹0.08 per impression
    return 0.08;
  }
  const spec = PARTNER_BENCHMARKS.find((b) => b.provider === provider);
  if (!spec) return 0;
  return Number((spec.benchmarkPayoutInr * spec.assumedConversionRate).toFixed(2));
}

export function pickContextualSponsor(params: {
  originLabel?: string | null;
  destinationLabel?: string | null;
  departureMins?: number | null;
  uberHref?: string;
  olaHref?: string;
}): ContextualSponsor {
  const combined = `${params.originLabel ?? ''} ${params.destinationLabel ?? ''}`.toLowerCase();
  const isNight =
    typeof params.departureMins === 'number' &&
    (params.departureMins >= 1320 || params.departureMins < 330);

  if (isNight && params.uberHref) {
    return {
      id: 'sponsor-night-ride',
      badge: 'Sponsored · Late-Night Ride',
      title: 'Need a direct night pickup? Pre-fill Uber or Ola in 1 tap',
      description:
        'Skip waiting on dark arterial roads — launch pre-filled pickup & destination directly.',
      ctaLabel: 'Open Uber Pickup',
      href: params.uberHref,
      provider: 'uber',
      cpcInr: 6.6,
    };
  }

  if (
    combined.includes('manyata') ||
    combined.includes('electronic') ||
    combined.includes('whitefield') ||
    combined.includes('indiranagar')
  ) {
    return {
      id: 'sponsor-techpark-pass',
      badge: 'Sponsored · Commuter Pass',
      title: 'Save up to 35% on daily Metro + AC Vajra passes',
      description:
        'Get a Namma Metro NCMC Smart Card + BMTC Tummoc Monthly Pass for daily tech-corridor commutes.',
      ctaLabel: 'Explore Metro Pass',
      href: 'https://www.bmrc.co.in',
      provider: 'sponsored_slot',
      cpcInr: 4,
    };
  }

  if (
    combined.includes('svit') ||
    combined.includes('rajanukunte') ||
    combined.includes('yelahanka') ||
    combined.includes('college') ||
    combined.includes('school')
  ) {
    return {
      id: 'sponsor-campus-mobility',
      badge: 'Sponsored · Student & Campus Mobility',
      title: 'Student BMTC Pass & Quick Last-Mile Auto/Bike Handoff',
      description:
        'Eligible Bengaluru students can apply for subsidized BMTC Student Passes via Seva Sindhu or book quick campus-gate connectors.',
      ctaLabel: 'Book Campus Ride (Ola)',
      href: params.olaHref || 'https://mybmtc.karnataka.gov.in',
      provider: params.olaHref ? 'ola' : 'sponsored_slot',
      cpcInr: 4,
    };
  }

  return {
    id: 'sponsor-local-blr',
    badge: 'Sponsored · Commuter Utility',
    title: 'Namma Metro QR Tickets & Instant Last-Mile Pickup',
    description:
      'Skip counter queues with official Metro QR / NCMC passes or launch pre-filled pickup options for the final stretch.',
    ctaLabel: params.uberHref ? 'Open Uber Pickup' : 'Metro Ticket Info',
    href: params.uberHref || 'https://english.bmrc.co.in/',
    provider: params.uberHref ? 'uber' : 'sponsored_slot',
    cpcInr: 4,
  };
}

export function appendServerMonetizationEvent(
  event: Omit<MonetizationEvent, 'id' | 'timestampIso' | 'projectedValueInr'>,
): MonetizationEvent {
  const full: MonetizationEvent = {
    ...event,
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectedValueInr: estimateEventProjectedValueInr(event.provider, event.eventType),
    timestampIso: new Date().toISOString(),
  };
  serverEvents.unshift(full);
  if (serverEvents.length > MAX_SERVER_EVENTS) {
    serverEvents.length = MAX_SERVER_EVENTS;
  }
  return full;
}

export function getServerMonetizationEvents(): MonetizationEvent[] {
  return [...serverEvents];
}

export function readClientMonetizationEvents(): MonetizationEvent[] {
  return [];
}

export function trackMonetizationEventClient(
  event: Omit<MonetizationEvent, 'id' | 'timestampIso' | 'projectedValueInr'>,
): void {
  if (typeof window === 'undefined') return;
  try {
    // Never store revenue estimates or earnings ledgers on public commuter browsers
    window.localStorage.removeItem(LOCAL_LEDGER_KEY);
  } catch {
    // Ignore storage errors
  }

  void fetch('/api/monetize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {});
}

export interface MonetizationSummary {
  totalClicks: number;
  totalImpressions: number;
  ctrPct: number;
  projectedRevenueInr: number;
  byProvider: Record<
    MonetizableProvider,
    { clicks: number; impressions: number; projectedInr: number }
  >;
  recentEvents: MonetizationEvent[];
}

export function summarizeMonetizationEvents(
  events: MonetizationEvent[],
): MonetizationSummary {
  const byProvider: MonetizationSummary['byProvider'] = {
    uber: { clicks: 0, impressions: 0, projectedInr: 0 },
    ola: { clicks: 0, impressions: 0, projectedInr: 0 },
    rapido: { clicks: 0, impressions: 0, projectedInr: 0 },
    namma_yatri: { clicks: 0, impressions: 0, projectedInr: 0 },
    google_directions: { clicks: 0, impressions: 0, projectedInr: 0 },
    sponsored_slot: { clicks: 0, impressions: 0, projectedInr: 0 },
  };

  let totalClicks = 0;
  let totalImpressions = 0;
  let projectedRevenueInr = 0;

  for (const evt of events) {
    const bucket = byProvider[evt.provider];
    if (evt.eventType === 'click') {
      totalClicks += 1;
      if (bucket) bucket.clicks += 1;
    } else {
      totalImpressions += 1;
      if (bucket) bucket.impressions += 1;
    }
    projectedRevenueInr += evt.projectedValueInr;
    if (bucket) bucket.projectedInr += evt.projectedValueInr;
  }

  const ctrPct =
    totalImpressions > 0
      ? Number(((totalClicks / totalImpressions) * 100).toFixed(1))
      : 0;

  return {
    totalClicks,
    totalImpressions,
    ctrPct,
    projectedRevenueInr: Number(projectedRevenueInr.toFixed(2)),
    byProvider,
    recentEvents: events.slice(0, 20),
  };
}
