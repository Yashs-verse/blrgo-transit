import type { Metadata } from 'next';
import { PartnerDashboard } from '@/components/PartnerDashboard';

export const metadata: Metadata = {
  title: 'Owner Access — BLRGo',
  description: 'Restricted administrative console.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function PartnersPage() {
  return <PartnerDashboard />;
}
