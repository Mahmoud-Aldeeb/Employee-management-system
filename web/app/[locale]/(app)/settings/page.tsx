import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import SettingsView from '@/components/settings/SettingsView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Settings') };
}

export default function SettingsPage() {
  return <SettingsView />;
}