import type { Metadata } from 'next';
import CorrectionsAdminView from '@/components/attendance/CorrectionsAdminView';

export const metadata: Metadata = { title: 'Attendance Corrections' };

export default function CorrectionsPage() {
  return <CorrectionsAdminView />;
}
