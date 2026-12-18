'use client';

import { useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Loading from '@/components/Loading';
import { useDashboard } from '@/hooks/use-dashboard';
import { getErrorMessage } from '@/lib/errors';
import AdminDashboard from './AdminDashboard';
import EmployeeDashboard from './EmployeeDashboard';

export default function DashboardView() {
  const { t } = useDisplay();
  const { data, isPending, isError, error } = useDashboard();

  useEffect(() => {
    if (isError) {
      toast.error(getErrorMessage(error, t('dashboard.loadFailed')));
    }
  }, [isError, error, t]);

  if (isPending) return <Loading fullScreen={false} />;

  if (!data) {
    return (
      <p className="text-center text-slate-500 py-12">
        {t('dashboard.loadFailed')}
      </p>
    );
  }

  return data.role === 'ADMIN' ? (
    <AdminDashboard data={data} />
  ) : (
    <EmployeeDashboard data={data} />
  );
}
