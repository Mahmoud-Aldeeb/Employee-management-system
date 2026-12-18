import type { Metadata } from 'next';
import PrintPayslipView from '@/components/payslips/PrintPayslipView';

/**
 * The print view writes its own title in the reader's language once the
 * payslip loads, so this stays a plain title: awaiting the address here would
 * turn the page dynamic and block its prerender.
 */
export const metadata: Metadata = { title: 'Payslip' };

export default function PrintPayslipPage() {
  return <PrintPayslipView />;
}
