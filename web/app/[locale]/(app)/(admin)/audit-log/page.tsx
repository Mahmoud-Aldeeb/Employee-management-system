import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import AuditLogView from '@/components/audit-log/AuditLogView';
import OwnerOnly from '@/components/OwnerOnly';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Audit Log') };
}

export default function AuditLogPage() {
  return (
    <OwnerOnly>
      <AuditLogView />
    </OwnerOnly>
  );
}
