'use client';

import { FileTextIcon } from 'lucide-react';
import EmployeeDocuments from '@/components/employees/EmployeeDocuments';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useSession } from '@/hooks/use-auth';

/**
 * The documents of the signed-in employee: the same files an admin sees on the
 * employee page, read only. Accounts without an employee record have none.
 */
export default function MyDocumentsSection() {
  const { t } = useDisplay();
  const { data: session } = useSession();

  if (session?.role !== 'EMPLOYEE') return null;

  return (
    <section aria-labelledby="my-documents-title" className="card mb-6 max-w-3xl p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="rounded-lg bg-slate-100 p-2.5">
          <FileTextIcon className="size-5 text-slate-600" />
        </div>
        <div>
          <h2 id="my-documents-title" className="font-medium text-slate-900">
            {t('myDocuments.title')}
          </h2>
          <p className="text-sm text-slate-500">{t('myDocuments.subtitle')}</p>
        </div>
      </div>

      <EmployeeDocuments mine canManage={false} />
    </section>
  );
}
