import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import PayslipsView from '@/components/payslips/PayslipsView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Payslips') };
}

export default function PayslipsPage() {
  return <PayslipsView />;
}