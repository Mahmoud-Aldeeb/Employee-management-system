import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import TeamCalendarView from '@/components/team-calendar/TeamCalendarView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Team Calendar') };
}

export default function TeamCalendarPage() {
  return <TeamCalendarView />;
}