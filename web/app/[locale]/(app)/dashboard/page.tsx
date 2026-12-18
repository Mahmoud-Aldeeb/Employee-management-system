import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import DashboardView from '@/components/dashboard/DashboardView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Dashboard') };
}

export default function DashboardPage() {
  return <DashboardView />;
}