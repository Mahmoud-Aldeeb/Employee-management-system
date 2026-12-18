'use client';

import { LockIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useSession } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { getErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import AdminAccessSection from './AdminAccessSection';
import CompanySettingsSection from './CompanySettingsSection';
import HolidaysSection from './HolidaysSection';
import MyDocumentsSection from './MyDocumentsSection';
import PasswordForm from './PasswordForm';
import ProfileForm from './ProfileForm';
import SettingsIdentity from './SettingsIdentity';
import SystemStatusSection from './SystemStatusSection';
import SettingsNav, { SETTINGS_SECTIONS, type SettingsSectionId } from './SettingsNav';
import WorkplacesSection from './workplaces/WorkplacesSection';

export default function SettingsView() {
  const { t } = useDisplay();
  const [section, setSection] = useState<SettingsSectionId>('profile');
  const { data: session } = useSession();
  const { data: profile, isPending, isError, error } = useProfile();
  const isAdmin = session?.role === 'ADMIN';
  const canEditSettings = hasPermission(session, 'EDIT_SETTINGS');
  const isOwnerAdmin = session?.isOwnerAdmin === true;
  const hasEmployeeRecord = Boolean(profile?._id);

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, t('settings.loadFailed')));
  }, [isError, error, t]);

  const sections = useMemo(
    () =>
      SETTINGS_SECTIONS.filter((entry) => {
        if (entry.id === 'profile') return hasEmployeeRecord;
        if (entry.group === 'mine') return true;
        if (entry.id === 'company') return isAdmin;
        if (entry.id === 'access') return isOwnerAdmin;
        if (entry.id === 'status') return isOwnerAdmin;
        return canEditSettings;
      }),
    [hasEmployeeRecord, isAdmin, canEditSettings, isOwnerAdmin],
  );

  // A section can disappear when a permission or a record does, so fall back.
  const active = sections.some((entry) => entry.id === section)
    ? section
    : (sections[0]?.id ?? 'security');

  if (isPending) return <Loading fullScreen={false} />;

  const renderSection = () => {
    switch (active) {
      case 'profile':
        return (
          <>
            {profile && <ProfileForm profile={profile} />}
            <MyDocumentsSection />
          </>
        );
      case 'company':
        return canEditSettings ? (
          <CompanySettingsSection />
        ) : (
          <div className="card p-4 sm:p-6">
            <h2 className="text-base font-medium text-slate-900">
              {t('settings.locked.title')}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{t('settings.locked.body')}</p>
          </div>
        );
      case 'holidays':
        return <HolidaysSection />;
      case 'locations':
        return <WorkplacesSection />;
      case 'access':
        return <AdminAccessSection />;
      case 'status':
        return <SystemStatusSection />;
      default:
        return (
          <section className="card p-4 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-4 text-base font-medium text-slate-900">
              <LockIcon className="size-5 text-slate-400" /> {t('password.title')}
            </h2>
            <PasswordForm />
          </section>
        );
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">{t('settings.title')}</h1>
        <p className="page-subtitle hidden sm:block">{t('settings.subtitle')}</p>
      </div>

      {profile && <SettingsIdentity profile={profile} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <SettingsNav sections={sections} active={active} onSelect={setSection} />
        <div className="min-w-0 max-w-3xl space-y-6">{renderSection()}</div>
      </div>
    </div>
  );
}
