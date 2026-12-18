import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import AttendanceView from '@/components/attendance/AttendanceView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Attendance') };
}

export default function AttendancePage() {
  return <AttendanceView />;
}