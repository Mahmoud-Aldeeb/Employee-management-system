import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import AnalyticsView from '@/components/analytics/AnalyticsView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Analytics') };
}

export default function AnalyticsPage() {
  return <AnalyticsView />;
}