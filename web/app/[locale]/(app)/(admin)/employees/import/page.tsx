import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import EmployeeImportView from '@/components/employees/EmployeeImportView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Import employees') };
}

export default function EmployeeImportPage() {
  return <EmployeeImportView />;
}
