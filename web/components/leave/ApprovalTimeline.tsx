import {
  CheckIcon,
  ClockIcon,
  MinusIcon,
  SendIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { stepStates, type StepState } from '@/lib/approvals';
import { formatTimestamp } from '@/lib/timestamps';
import type { ApprovalStep, LeaveStatus } from '@/types';

const STATE_STYLES: Record<StepState, { icon: LucideIcon; marker: string; label: string }> = {
  approved: { icon: CheckIcon, marker: 'bg-emerald-100 text-emerald-700', label: 'Approved' },
  rejected: { icon: XIcon, marker: 'bg-rose-100 text-rose-700', label: 'Rejected' },
  waiting: { icon: ClockIcon, marker: 'bg-amber-100 text-amber-700', label: 'Waiting for a decision' },
  upcoming: { icon: MinusIcon, marker: 'bg-slate-100 text-slate-400', label: 'Not reached yet' },
  skipped: { icon: MinusIcon, marker: 'bg-slate-100 text-slate-400', label: 'Not needed' },
};

const FINAL_STYLES: Record<
  LeaveStatus,
  { icon: LucideIcon; marker: string; title: string; subtitle: string }
> = {
  APPROVED: {
    icon: CheckIcon,
    marker: 'bg-emerald-100 text-emerald-700',
    title: 'Approved and recorded',
    subtitle: 'The leave is recorded and shows on the team calendar.',
  },
  REJECTED: {
    icon: XIcon,
    marker: 'bg-rose-100 text-rose-700',
    title: 'Request closed',
    subtitle: 'It was rejected, so nothing was recorded.',
  },
  PENDING: {
    icon: ClockIcon,
    marker: 'bg-slate-100 text-slate-500',
    title: 'Final decision',
    subtitle: 'Pending until every manager approves.',
  },
  CANCELLED: {
    icon: MinusIcon,
    marker: 'bg-slate-100 text-slate-500',
    title: 'Cancelled',
    subtitle: 'The leave no longer counts, so its days are back in the balance.',
  },
};

function when(iso: string) {
  const { date, time } = formatTimestamp(iso);
  return `${date} · ${time}`;
}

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
  return (
    <li className="relative flex gap-3 pb-6 last:pb-0">
      {!last && (
        <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 -ml-px w-px bg-slate-200" />
      )}
      <span className={`relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ${marker}`}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-medium text-slate-900">{title}</p>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        {(label || at) && (
          <p className="mt-0.5 text-xs text-slate-500">
            {label && <span className="font-medium">{label}</span>}
            {label && at && <span aria-hidden="true"> · </span>}
            {at && <span className="text-slate-400">{when(at)}</span>}
          </p>
        )}
        {note && (
          <p className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{`Note: ${note}`}</p>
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
  const states = stepStates(steps, status);
  const final = FINAL_STYLES[status];

  return (
    <ol aria-label="Approval progress">
      <Row
        icon={SendIcon}
        marker="bg-indigo-100 text-indigo-700"
        title="Request submitted"
        at={submittedAt}
      />
      {steps.map((step, index) => {
        const style = STATE_STYLES[states[index]];

        return (
          <Row
            key={step.level}
            icon={style.icon}
            marker={style.marker}
            title={step.auto ? 'Recorded automatically' : step.approverName}
            subtitle={
              step.auto
                ? 'There is no manager above, so no approval was needed.'
                : step.approverPosition || undefined
            }
            label={step.auto ? undefined : style.label}
            at={step.decidedAt}
            note={step.note}
          />
        );
      })}
      <Row
        icon={final.icon}
        marker={final.marker}
        title={final.title}
        subtitle={final.subtitle}
        last
      />
    </ol>
  );
}
