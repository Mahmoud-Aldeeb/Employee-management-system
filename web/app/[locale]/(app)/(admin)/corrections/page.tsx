import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import CorrectionsAdminView from '@/components/attendance/CorrectionsAdminView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Attendance Corrections') };
}

export default function CorrectionsPage() {
  return <CorrectionsAdminView />;
}
