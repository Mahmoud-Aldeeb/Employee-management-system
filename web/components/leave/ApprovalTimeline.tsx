'use client';

import {
  CheckIcon,
  ClockIcon,
  MinusIcon,
  SendIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { stepStates, type StepState } from '@/lib/approvals';
import type { MessageKey } from '@/lib/i18n/messages';
import { formatTimestamp } from '@/lib/timestamps';
import type { ApprovalStep, LeaveStatus } from '@/types';

const STATE_STYLES: Record<
  StepState,
  { icon: LucideIcon; marker: string; label: MessageKey }
> = {
  approved: { icon: CheckIcon, marker: 'bg-emerald-100 text-emerald-700', label: 'timeline.state.approved' },
  rejected: { icon: XIcon, marker: 'bg-rose-100 text-rose-700', label: 'timeline.state.rejected' },
  waiting: { icon: ClockIcon, marker: 'bg-amber-100 text-amber-700', label: 'timeline.state.waiting' },
  upcoming: { icon: MinusIcon, marker: 'bg-slate-100 text-slate-400', label: 'timeline.state.upcoming' },
  skipped: { icon: MinusIcon, marker: 'bg-slate-100 text-slate-400', label: 'timeline.state.skipped' },
};

const FINAL_STYLES: Record<
  LeaveStatus,
  { icon: LucideIcon; marker: string; title: MessageKey; subtitle: MessageKey }
> = {
  APPROVED: {
    icon: CheckIcon,
    marker: 'bg-emerald-100 text-emerald-700',
    title: 'timeline.final.APPROVED.title',
    subtitle: 'timeline.final.APPROVED.subtitle',
  },
  REJECTED: {
    icon: XIcon,
    marker: 'bg-rose-100 text-rose-700',
    title: 'timeline.final.REJECTED.title',
    subtitle: 'timeline.final.REJECTED.subtitle',
  },
  PENDING: {
    icon: ClockIcon,
    marker: 'bg-slate-100 text-slate-500',
    title: 'timeline.final.PENDING.title',
    subtitle: 'timeline.final.PENDING.subtitle',
  },
  CANCELLED: {
    icon: MinusIcon,
    marker: 'bg-slate-100 text-slate-500',
    title: 'timeline.final.CANCELLED.title',
    subtitle: 'timeline.final.CANCELLED.subtitle',
  },
};

interface RowProps {
  icon: LucideIcon;
  marker: string;
  title: string;
  subtitle?: string;
  label?: string;
  at?: string | null;
  note?: string | null;
  last?: boolean;
}

function Row({ icon: Icon, marker, title, subtitle, label, at, note, last }: RowProps) {
  const { t, locale } = useDisplay();
  const when = at ? formatTimestamp(at, locale) : null;

  return (
    <li className="relative flex gap-3 pb-6 last:pb-0">
      {!last && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 start-4 top-8 -ms-px w-px bg-slate-200"
        />
      )}
      <span className={`relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ${marker}`}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-medium text-slate-900">{title}</p>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        {(label || when) && (
          <p className="mt-0.5 text-xs text-slate-500">
            {label && <span className="font-medium">{label}</span>}
            {label && when && <span aria-hidden="true"> · </span>}
            {when && <span className="text-slate-400">{`${when.date} · ${when.time}`}</span>}
          </p>
        )}
        {note && (
          <p className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
            {t('timeline.note', { note })}
          </p>
        )}
      </div>
    </li>
  );
}

interface ApprovalTimelineProps {
  steps: readonly ApprovalStep[];
  status: LeaveStatus;
  submittedAt: string;
}

export default function ApprovalTimeline({ steps, status, submittedAt }: ApprovalTimelineProps) {
  const { t } = useDisplay();
  const states = stepStates(steps, status);
  const final = FINAL_STYLES[status];

  return (
    <ol aria-label={t('timeline.label')}>
      <Row
        icon={SendIcon}
        marker="bg-indigo-100 text-indigo-700"
        title={t('timeline.submitted')}
        at={submittedAt}
      />
      {steps.map((step, index) => {
        const style = STATE_STYLES[states[index]];

        return (
          <Row
            key={step.level}
            icon={style.icon}
            marker={style.marker}
            title={step.auto ? t('timeline.recordedAutomatically') : step.approverName}
            subtitle={step.auto ? t('timeline.noManager') : step.approverPosition || undefined}
            label={step.auto ? undefined : t(style.label)}
            at={step.decidedAt}
            note={step.note}
          />
        );
      })}
      <Row
        icon={final.icon}
        marker={final.marker}
        title={t(final.title)}
        subtitle={t(final.subtitle)}
        last
      />
    </ol>
  );
}
