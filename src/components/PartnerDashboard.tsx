'use client';

import {
  ArrowLeft,
  BadgeIndianRupee,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  MousePointerClick,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  type MonetizationSummary,
  PARTNER_BENCHMARKS,
} from '@/lib/monetize';

interface ServerApiPayload {
  summary: MonetizationSummary;
  configuredChannels: {
    uberClientId: boolean;
    olaAffiliate: boolean;
    rapidoAffiliate: boolean;
    nammaYatriAffiliate: boolean;
    adsense: boolean;
  };
}

type AuthState = 'checking' | 'locked' | 'authorized';

export function PartnerDashboard() {
  const [authState, setAuthState] = useState<AuthState>('checking');
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  const [serverData, setServerData] = useState<ServerApiPayload | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Interactive Monthly Revenue Simulator state
  const [dailyCommuters, setDailyCommuters] = useState(2500);
  const [handoffCtrPct, setHandoffCtrPct] = useState(8);
  const [adCtrPct, setAdCtrPct] = useState(3);

  const loadAnalytics = useCallback(() => {
    setIsRefreshing(true);
    fetch('/api/monetize', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401 || res.status === 503) {
          setServerData(null);
          setAuthState('locked');
          return;
        }
        if (!res.ok) return;
        const json = (await res.json()) as ServerApiPayload;
        setServerData(json);
        setAuthState('authorized');
      })
      .catch(() => {
        setAuthState('locked');
      })
      .finally(() => setIsRefreshing(false));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [loadAnalytics]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminKeyInput.trim()) return;
    setIsSubmittingAuth(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/monetize/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: adminKeyInput.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setAuthError(json.error || 'Access denied.');
        return;
      }
      setAdminKeyInput('');
      loadAnalytics();
    } catch {
      setAuthError('Unable to reach authentication endpoint.');
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleLockConsole = async () => {
    await fetch('/api/monetize/auth', { method: 'DELETE' }).catch(() => {});
    setServerData(null);
    setAuthState('locked');
  };

  const mergedSummary: MonetizationSummary = useMemo(
    () =>
      serverData?.summary ?? {
        totalClicks: 0,
        totalImpressions: 0,
        ctrPct: 0,
        projectedRevenueInr: 0,
        byProvider: {
          uber: { clicks: 0, impressions: 0, projectedInr: 0 },
          ola: { clicks: 0, impressions: 0, projectedInr: 0 },
          rapido: { clicks: 0, impressions: 0, projectedInr: 0 },
          namma_yatri: { clicks: 0, impressions: 0, projectedInr: 0 },
          google_directions: { clicks: 0, impressions: 0, projectedInr: 0 },
          sponsored_slot: { clicks: 0, impressions: 0, projectedInr: 0 },
        },
        recentEvents: [],
      },
    [serverData],
  );

  // Monthly Projected SaaS Revenue (30 days)
  const monthlyProjection = useMemo(() => {
    const monthlySearches = dailyCommuters * 30;
    const rideClicks = monthlySearches * (handoffCtrPct / 100);
    // Weighted avg expected affiliate value per ride handoff click (~₹4.85 based on 12% booking * ₹35-55 CPA)
    const rideCommissionInr = Math.round(rideClicks * 4.85);
    const adClicks = monthlySearches * (adCtrPct / 100);
    const sponsoredAdInr = Math.round(adClicks * 4.0 + (monthlySearches / 1000) * 80);
    return {
      monthlySearches,
      rideClicks: Math.round(rideClicks),
      rideCommissionInr,
      adClicks: Math.round(adClicks),
      sponsoredAdInr,
      totalInr: rideCommissionInr + sponsoredAdInr,
    };
  }, [dailyCommuters, handoffCtrPct, adCtrPct]);

  const channelStatusMap: Record<string, boolean> = {
    uber: Boolean(serverData?.configuredChannels?.uberClientId),
    ola: Boolean(serverData?.configuredChannels?.olaAffiliate),
    rapido: Boolean(serverData?.configuredChannels?.rapidoAffiliate),
    namma_yatri: Boolean(serverData?.configuredChannels?.nammaYatriAffiliate),
    sponsored_slot: Boolean(serverData?.configuredChannels?.adsense),
  };

  if (authState !== 'authorized') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,_#f8fafc_0%,_#eef2f7_100%)] px-4 py-8 text-slate-900">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-sm backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              <Lock className="h-3 w-3 text-slate-600" aria-hidden="true" />
              <span>Private Owner Route</span>
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>BLRGo App</span>
            </Link>
          </div>

          <h1 className="mt-4 text-lg font-bold tracking-tight text-slate-900">
            Owner Access Required
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {authState === 'checking'
              ? 'Checking private session…'
              : 'Enter your server PARTNER_ADMIN_KEY to unlock revenue telemetry and payout settings.'}
          </p>

          {authState === 'locked' && (
            <form onSubmit={handleUnlock} className="mt-4 space-y-3">
              <div>
                <label htmlFor="partner-admin-key" className="sr-only">
                  Partner Admin Key
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="partner-admin-key"
                    type="password"
                    value={adminKeyInput}
                    onChange={(e) => setAdminKeyInput(e.target.value)}
                    placeholder="Enter PARTNER_ADMIN_KEY"
                    autoComplete="current-password"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {authError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmittingAuth || !adminKeyInput.trim()}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                {isSubmittingAuth ? 'Verifying…' : 'Unlock Owner Console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[radial-gradient(ellipse_at_top,_#f8fafc_0%,_#eef2f7_100%)] px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-4 shadow-xs backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to BLRGo</span>
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                BLRGo Partner &amp; Ad Monetization Console
              </h1>
              <p className="text-xs text-slate-500">
                Private owner analytics · Ride-hailing attribution &amp; non-intrusive ads
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAnalytics}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLockConsole}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock</span>
            </button>
          </div>
        </header>

        {/* Live Telemetry KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-xs">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <MousePointerClick className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Tracked Partner Clicks
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {mergedSummary.totalClicks}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Outbound ride &amp; sponsor clicks</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-xs">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Megaphone className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              Sponsored Impressions
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {mergedSummary.totalImpressions}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              CTR: {mergedSummary.ctrPct}%
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-xs">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <BadgeIndianRupee className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Projected Session Value
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
              ₹{mergedSummary.projectedRevenueInr.toFixed(2)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">At India CPA/CPC benchmarks</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-xs">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <TrendingUp className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Projected Monthly MRR
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              ₹{monthlyProjection.totalInr.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              At {dailyCommuters.toLocaleString('en-IN')} daily users
            </p>
          </div>
        </section>

        {/* Interactive SaaS Revenue Model Simulator */}
        <section className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-xs">
          <h2 className="text-sm font-bold tracking-tight text-slate-900">
            Bengaluru SaaS Revenue Model Simulator
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Estimate monthly affiliate commissions (Uber/Ola/Rapido/Namma Yatri CPA) + native corridor sponsor revenue.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs">
              <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                <span>Daily Active Commuters</span>
                <span>{dailyCommuters.toLocaleString('en-IN')}</span>
              </div>
              <input
                type="range"
                min={500}
                max={25000}
                step={500}
                value={dailyCommuters}
                onChange={(e) => setDailyCommuters(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                <span>Last-Mile Ride Handoff CTR</span>
                <span>{handoffCtrPct}%</span>
              </div>
              <input
                type="range"
                min={2}
                max={25}
                step={1}
                value={handoffCtrPct}
                onChange={(e) => setHandoffCtrPct(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <div className="flex justify-between font-semibold text-slate-700 tabular-nums">
                <span>Sponsored Card CTR</span>
                <span>{adCtrPct}%</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={1}
                value={adCtrPct}
                onChange={(e) => setAdCtrPct(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </label>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-3 tabular-nums">
            <div>
              <p className="text-slate-500">Monthly Searches</p>
              <p className="mt-0.5 text-base font-bold text-slate-900">
                {monthlyProjection.monthlySearches.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Ride Affiliate Payout Est.</p>
              <p className="mt-0.5 text-base font-bold text-emerald-700">
                ₹{monthlyProjection.rideCommissionInr.toLocaleString('en-IN')} / mo
              </p>
            </div>
            <div>
              <p className="text-slate-500">Native Sponsors + AdSense Est.</p>
              <p className="mt-0.5 text-base font-bold text-indigo-700">
                ₹{monthlyProjection.sponsoredAdInr.toLocaleString('en-IN')} / mo
              </p>
            </div>
          </div>
        </section>

        {/* Partner Integration Matrix + Live Attribution Stream */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-xs">
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              Partner Channels &amp; Live Payout Setup
            </h2>
            <div className="mt-3 space-y-2.5">
              {PARTNER_BENCHMARKS.map((item) => {
                const stats = mergedSummary.byProvider[item.provider];
                const isLiveId = Boolean(channelStatusMap[item.provider]);
                return (
                  <div
                    key={item.provider}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{item.label}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isLiveId
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isLiveId ? (
                            <>
                              <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                              Partner ID Active
                            </>
                          ) : (
                            'Attribution Ready'
                          )}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.model} · ~₹{item.benchmarkPayoutInr} benchmark · Env:{' '}
                        <code className="rounded bg-slate-200/70 px-1 text-[10px]">
                          {item.envVarName}
                        </code>
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-bold text-slate-900">{stats?.clicks ?? 0} clicks</p>
                      <p className="text-[11px] text-emerald-700">
                        ₹{(stats?.projectedInr ?? 0).toFixed(2)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              <p className="font-bold text-slate-800">How real payouts activate:</p>
              <ol className="mt-1 list-inside list-decimal space-y-1">
                <li>
                  <strong>Uber:</strong> Register an app on{' '}
                  <a
                    href="https://developer.uber.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline"
                  >
                    developer.uber.com <ExternalLink className="h-2.5 w-2.5" />
                  </a>{' '}
                  and add <code className="rounded bg-slate-200/70 px-1">NEXT_PUBLIC_UBER_CLIENT_ID</code>.
                </li>
                <li>
                  <strong>Rapido, Ola &amp; Uber India CPA:</strong> Join{' '}
                  <a
                    href="https://www.cuelinks.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Cuelinks
                  </a>{' '}
                  or{' '}
                  <a
                    href="https://www.admitad.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Admitad India
                  </a>
                  , generate campaign tracking URLs, and paste them into Vercel Env Vars.
                </li>
                <li>
                  <strong>Display Ads:</strong> Add{' '}
                  <code className="rounded bg-slate-200/70 px-1">NEXT_PUBLIC_ADSENSE_CLIENT</code> &amp;{' '}
                  <code className="rounded bg-slate-200/70 px-1">NEXT_PUBLIC_ADSENSE_SLOT</code> to switch native cards to live Google AdSense.
                </li>
              </ol>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-xs">
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              Recent Outbound Click &amp; Ad Event Ledger
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Click Uber, Ola, Rapido, Namma Yatri, or Sponsored cards on any trip to see live tracking here.
            </p>

            {mergedSummary.recentEvents.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No tracked partner clicks yet in this session. Search a Bengaluru route and tap Uber, Ola, Rapido, or the Sponsored card to record live attribution events.
              </div>
            ) : (
              <div className="mt-3 max-h-[380px] space-y-2 overflow-y-auto pr-1">
                {mergedSummary.recentEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        <span className="uppercase">{evt.provider.replace('_', ' ')}</span> ·{' '}
                        <span className="text-slate-600">{evt.eventType}</span>
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {evt.originLabel} → {evt.destinationLabel}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-bold text-emerald-700">
                        +₹{evt.projectedValueInr.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {evt.placement.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
