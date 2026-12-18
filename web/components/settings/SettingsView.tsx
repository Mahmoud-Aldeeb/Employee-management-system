'use client';

import { LockIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import PermissionNotice from '@/components/PermissionNotice';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useSession } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { getErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import AdminAccessSection from './AdminAccessSection';
import CompanySettingsSection from './CompanySettingsSection';
import HolidaysSection from './HolidaysSection';
import MyDocumentsSection from './MyDocumentsSection';
import ChangePasswordModal from './ChangePasswordModal';
import ProfileForm from './ProfileForm';
import WorkplacesSection from './workplaces/WorkplacesSection';

export default function SettingsView() {
  const { t } = useDisplay();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const { data: session } = useSession();
  const { data: profile, isPending, isError, error } = useProfile();
  const isAdmin = session?.role === 'ADMIN';
  const canEditSettings = hasPermission(session, 'EDIT_SETTINGS');
  const isOwnerAdmin = session?.isOwnerAdmin === true;

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, t('settings.loadFailed')));
  }, [isError, error, t]);

  if (isPending) return <Loading fullScreen={false} />;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">{t('settings.title')}</h1>
        <p className="page-subtitle">{t('settings.subtitle')}</p>
      </div>

      {profile && <ProfileForm profile={profile} />}

      <MyDocumentsSection />

      {isAdmin && canEditSettings && <CompanySettingsSection />}

      {isAdmin && canEditSettings && <HolidaysSection />}

      {isAdmin && canEditSettings && <WorkplacesSection />}

      {isAdmin && !canEditSettings && (
        <PermissionNotice title={t('settings.locked.title')}>
          {t('settings.locked.body')}
        </PermissionNotice>
      )}

      {isAdmin && isOwnerAdmin && <AdminAccessSection />}

      <div className="card flex max-w-md flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-slate-100 p-2.5">
            <LockIcon className="size-5 text-slate-600" />
          </div>
          <div>
            <p className="font-medium text-slate-900">{t('settings.password.title')}</p>
            <p className="text-sm text-slate-500">{t('settings.password.subtitle')}</p>
          </div>
        </div>
        <button type="button" onClick={() => setPasswordOpen(true)} className="btn-secondary text-sm">
          {t('settings.password.change')}
        </button>
      </div>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
