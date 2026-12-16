import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BLRGo — Bengaluru Bus & Metro Transit',
    short_name: 'BLRGo',
    description:
      'Find BMTC buses, Namma Metro routes, official fares, and step-by-step directions anywhere across Bengaluru.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#0f172a',
    orientation: 'portrait-primary',
  };
}
