import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import NotificationsView from '@/components/notifications/NotificationsView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Notifications') };
}

export default function NotificationsPage() {
  return <NotificationsView />;
}