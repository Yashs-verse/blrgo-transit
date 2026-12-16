import { NextResponse } from 'next/server';
import {
  appendServerMonetizationEvent,
  getServerMonetizationEvents,
  type MonetizableProvider,
  summarizeMonetizationEvents,
} from '@/lib/monetize';
import { isPartnerRequestAuthorized } from '@/lib/partnerAuth';

const VALID_PROVIDERS = new Set<MonetizableProvider>([
  'uber',
  'ola',
  'rapido',
  'namma_yatri',
  'google_directions',
  'sponsored_slot',
]);

export async function GET(request: Request) {
  if (!isPartnerRequestAuthorized(request)) {
    return NextResponse.json(
      { error: 'Unauthorized. Owner authentication required.' },
      { status: 401 },
    );
  }

  const events = getServerMonetizationEvents();
  const summary = summarizeMonetizationEvents(events);
  const configuredChannels = {
    uberClientId: Boolean(process.env.NEXT_PUBLIC_UBER_CLIENT_ID?.trim()),
    olaAffiliate: Boolean(process.env.NEXT_PUBLIC_OLA_AFFILIATE_URL?.trim()),
    rapidoAffiliate: Boolean(process.env.NEXT_PUBLIC_RAPIDO_AFFILIATE_URL?.trim()),
    nammaYatriAffiliate: Boolean(process.env.NEXT_PUBLIC_NAMMAYATRI_AFFILIATE_URL?.trim()),
    adsense: Boolean(process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim()),
  };
  return NextResponse.json({ summary, configuredChannels }, { status: 200 });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
  }

  const provider = body.provider;
  const eventType = body.eventType === 'impression' ? 'impression' : 'click';
  const placement =
    body.placement === 'copilot' || body.placement === 'sponsored_card'
      ? body.placement
      : 'route_comparison';

  if (typeof provider !== 'string' || !VALID_PROVIDERS.has(provider as MonetizableProvider)) {
    return NextResponse.json({ error: 'Invalid provider.' }, { status: 400 });
  }

  const originLabel =
    typeof body.originLabel === 'string' && body.originLabel.trim()
      ? body.originLabel.trim().slice(0, 80)
      : 'Bengaluru Origin';
  const destinationLabel =
    typeof body.destinationLabel === 'string' && body.destinationLabel.trim()
      ? body.destinationLabel.trim().slice(0, 80)
      : 'Bengaluru Destination';
  const estimatedFareInr =
    typeof body.estimatedFareInr === 'number' && Number.isFinite(body.estimatedFareInr)
      ? Math.round(body.estimatedFareInr)
      : undefined;

  const recorded = appendServerMonetizationEvent({
    provider: provider as MonetizableProvider,
    eventType,
    placement,
    originLabel,
    destinationLabel,
    estimatedFareInr,
  });

  return NextResponse.json(
    { ok: true, id: recorded.id },
    { status: 201 },
  );
}
