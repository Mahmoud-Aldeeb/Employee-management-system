import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import LeaveView from '@/components/leave/LeaveView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Leave Management') };
}

export default function LeavePage() {
  return <LeaveView />;
}