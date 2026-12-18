'use client';

import { LockIcon, UserIcon } from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import type { MessageKey } from '@/lib/i18n/messages';

export type SettingsSectionId =
  | 'profile'
  | 'security'
  | 'company'
  | 'holidays'
  | 'locations'
  | 'access'
  | 'status';

export interface SettingsSection {
  id: SettingsSectionId;
  label: MessageKey;
  group: 'mine' | 'company';
}

/** The order the page offers its sections in, and which world each belongs to. */
export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: 'profile', label: 'settings.section.profile', group: 'mine' },
  { id: 'security', label: 'settings.section.security', group: 'mine' },
  { id: 'company', label: 'settings.section.company', group: 'company' },
  { id: 'holidays', label: 'settings.section.holidays', group: 'company' },
  { id: 'locations', label: 'settings.section.locations', group: 'company' },
  { id: 'access', label: 'settings.section.access', group: 'company' },
  { id: 'status', label: 'settings.section.status', group: 'company' },
];

const GROUP_LABELS: Record<SettingsSection['group'], MessageKey> = {
  mine: 'settings.group.mine',
  company: 'settings.group.company',
};

const GROUP_ICONS = {
  mine: UserIcon,
  company: LockIcon,
} as const;

interface SettingsNavProps {
  sections: SettingsSection[];
  active: SettingsSectionId;
  onSelect: (id: SettingsSectionId) => void;
}

export default function SettingsNav({ sections, active, onSelect }: SettingsNavProps) {
  const { t } = useDisplay();
  const groups = ['mine', 'company'] as const;

  return (
    <nav
      aria-label={t('settings.nav.aria')}
      className="rounded-xl bg-slate-50 p-3 lg:sticky lg:top-6 lg:bg-slate-50/70"
    >
      <div className="space-y-5">
        {groups.map((group) => {
          const items = sections.filter((section) => section.group === group);
          if (items.length === 0) return null;
          const Icon = GROUP_ICONS[group];

          return (
            <div key={group}>
              <p className="mb-2 flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Icon className="size-3.5" />
                {t(GROUP_LABELS[group])}
              </p>
              <ul className="flex flex-wrap gap-2 lg:flex-col">
                {items.map((section) => {
                  const selected = section.id === active;

                  return (
                    <li key={section.id} className="shrink-0">
                      <button
                        type="button"
                        aria-current={selected ? 'page' : undefined}
                        onClick={() => onSelect(section.id)}
                        className={`w-full whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:whitespace-normal lg:text-start ${
                          selected
                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 lg:bg-transparent lg:ring-0'
                        }`}
                      >
                        {t(section.label)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}
