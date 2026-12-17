import type { Metadata } from 'next';
import AuditLogView from '@/components/audit-log/AuditLogView';
import OwnerOnly from '@/components/OwnerOnly';

export const metadata: Metadata = { title: 'Audit Log' };

export default function AuditLogPage() {
  return (
    <OwnerOnly>
      <AuditLogView />
    </OwnerOnly>
  );
}
