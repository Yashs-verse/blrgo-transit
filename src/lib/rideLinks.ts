import type { LatLngPoint } from '@/types/transit';

export interface RideAppLink {
  id: 'uber' | 'ola' | 'namma_yatri' | 'rapido' | 'google_directions';
  name: string;
  subtitle: string;
  href: string;
  prefillsRoute: boolean;
  accentClass: string;
}

function wrapWithAffiliateRedirect(
  targetUrl: string,
  affiliateTemplate?: string,
): string {
  const tpl = affiliateTemplate?.trim();
  if (!tpl) return targetUrl;
  if (tpl.includes('{url}')) {
    return tpl.replace('{url}', encodeURIComponent(targetUrl));
  }
  const sep = tpl.includes('?') ? '&' : '?';
  return `${tpl}${sep}url=${encodeURIComponent(targetUrl)}`;
}

export function buildUberDeepLink(
  from: LatLngPoint,
  to: LatLngPoint,
  fromLabel?: string,
  toLabel?: string,
  clientIdOverride?: string,
): string {
  const params = new URLSearchParams({
    action: 'setPickup',
    'pickup[latitude]': String(from.lat),
    'pickup[longitude]': String(from.lng),
    'dropoff[latitude]': String(to.lat),
    'dropoff[longitude]': String(to.lng),
    'dropoff[formatted_address]': toLabel ? `${toLabel}, Bengaluru` : 'Bengaluru',
  });
  const clientId =
    clientIdOverride ?? process.env.NEXT_PUBLIC_UBER_CLIENT_ID?.trim();
  if (clientId) {
    params.set('client_id', clientId);
  }
  if (fromLabel) {
    params.set('pickup[nickname]', fromLabel);
    params.set('pickup[formatted_address]', `${fromLabel}, Bengaluru`);
  }
  if (toLabel) {
    params.set('dropoff[nickname]', toLabel);
  }
  const uberUrl = `https://m.uber.com/ul/?${params.toString()}`;
  return wrapWithAffiliateRedirect(
    uberUrl,
    process.env.NEXT_PUBLIC_UBER_AFFILIATE_URL,
  );
}

export function buildOlaDeepLink(
  from: LatLngPoint,
  to: LatLngPoint,
  fromLabel?: string,
  toLabel?: string,
  category?: 'auto' | 'mini' | 'bike',
): string {
  const params = new URLSearchParams({
    lat: String(from.lat),
    lng: String(from.lng),
    drop_lat: String(to.lat),
    drop_lng: String(to.lng),
    utm_source: 'blrgo',
    utm_medium: 'transit_referral',
    utm_campaign: 'last_mile',
  });
  if (fromLabel) {
    params.set('pickup_name', fromLabel);
  }
  if (toLabel) {
    params.set('drop_name', toLabel);
  }
  if (category) {
    params.set('category', category);
  }
  const olaUrl = `https://book.olacabs.com/?${params.toString()}`;
  return wrapWithAffiliateRedirect(
    olaUrl,
    process.env.NEXT_PUBLIC_OLA_AFFILIATE_URL,
  );
}

export function buildGoogleDirectionsDeepLink(
  from: LatLngPoint,
  to: LatLngPoint,
  travelmode: 'transit' | 'driving' | 'walking' = 'transit',
): string {
  const params = new URLSearchParams({
    api: '1',
    origin: `${from.lat},${from.lng}`,
    destination: `${to.lat},${to.lng}`,
    travelmode,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildCommuterAppLinks(params: {
  from: LatLngPoint;
  to: LatLngPoint;
  fromLabel?: string;
  toLabel?: string;
  mapsMode?: 'transit' | 'driving' | 'walking';
}): RideAppLink[] {
  const { from, to, fromLabel, toLabel, mapsMode = 'transit' } = params;
  return [
    {
      id: 'uber',
      name: 'Uber',
      subtitle: 'Direct Pickup → Drop',
      href: buildUberDeepLink(from, to, fromLabel, toLabel),
      prefillsRoute: true,
      accentClass: 'bg-slate-900 text-white hover:bg-slate-800 border-slate-900',
    },
    {
      id: 'ola',
      name: 'Ola',
      subtitle: 'Direct Pickup → Drop',
      href: buildOlaDeepLink(from, to, fromLabel, toLabel),
      prefillsRoute: true,
      accentClass: 'bg-lime-50 text-lime-900 hover:bg-lime-100 border-lime-300',
    },
    {
      id: 'google_directions',
      name: 'Live Ride & Transit',
      subtitle: 'Direct Origin → Drop',
      href: buildGoogleDirectionsDeepLink(from, to, mapsMode),
      prefillsRoute: true,
      accentClass: 'bg-blue-50 text-blue-800 hover:bg-blue-100 border-blue-200',
    },
    {
      id: 'namma_yatri',
      name: 'Namma Yatri',
      subtitle: 'Open App / Web',
      href: wrapWithAffiliateRedirect(
        'https://www.nammayatri.in',
        process.env.NEXT_PUBLIC_NAMMAYATRI_AFFILIATE_URL,
      ),
      prefillsRoute: false,
      accentClass: 'bg-amber-50 text-amber-900 hover:bg-amber-100 border-amber-300',
    },
    {
      id: 'rapido',
      name: 'Rapido',
      subtitle: 'Open App / Web',
      href: wrapWithAffiliateRedirect(
        'https://www.rapido.bike',
        process.env.NEXT_PUBLIC_RAPIDO_AFFILIATE_URL,
      ),
      prefillsRoute: false,
      accentClass: 'bg-yellow-50 text-yellow-900 hover:bg-yellow-100 border-yellow-300',
    },
  ];
}

export function formatRideRouteSummary(params: {
  fromLabel?: string | null;
  toLabel?: string | null;
  from: LatLngPoint;
  to: LatLngPoint;
}): string {
  const fromName =
    params.fromLabel?.trim() || `${params.from.lat.toFixed(5)}, ${params.from.lng.toFixed(5)}`;
  const toName =
    params.toLabel?.trim() || `${params.to.lat.toFixed(5)}, ${params.to.lng.toFixed(5)}`;
  return `Pickup: ${fromName} -> Drop: ${toName}`;
}
