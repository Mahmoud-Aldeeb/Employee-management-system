'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import type { Profile } from '@/types';

/**
 * Who the page belongs to, on one line: the name, the position and the email
 * never change here, so they do not get a card of their own.
 */
export default function SettingsIdentity({ profile }: { profile: Profile }) {
  const { t } = useDisplay();
  const name = `${profile.firstName} ${profile.lastName}`.trim();
  const initials = [profile.firstName, profile.lastName]
    .map((part) => part?.charAt(0) ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 pb-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
        {initials}
      </span>
      <span className="font-medium text-slate-900">{name}</span>
      {profile.position && (
        <>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-sm text-slate-500">{profile.position}</span>
        </>
      )}
      <span aria-hidden="true" className="text-slate-300">
        ·
      </span>
      <span className="text-sm text-slate-500">{profile.email}</span>
      {profile.staffNumber && (
        <>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-sm text-slate-500" dir="ltr">
            {t('profile.staffNumber')} {profile.staffNumber}
          </span>
        </>
      )}
      {profile.isDeleted && (
        <span className="rounded bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-600">
          {t('profile.deactivated')}
        </span>
      )}
    </div>
  );
}
