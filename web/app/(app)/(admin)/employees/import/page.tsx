import type { Metadata } from 'next';
import EmployeeImportView from '@/components/employees/EmployeeImportView';

export const metadata: Metadata = { title: 'Import employees' };

export default function EmployeeImportPage() {
  return <EmployeeImportView />;
}
