'use client';

import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useCurrency } from '@/components/CurrencyProvider';
import { formatMoney } from '@/lib/format';
import {
  componentAmount,
  percentLabel,
  salaryTotals,
  type SalaryTotals,
} from '@/lib/salary';
import type { SalaryComponent } from '@/types';

interface SalaryComponentsEditorProps {
  basicSalary: number;
  components: SalaryComponent[];
  onChange: (components: SalaryComponent[]) => void;
  /** Kept in every field's accessible name, so a test can point at one row. */
  idPrefix?: string;
  /** What the totals are called above them. */
  totalsLabel?: string;
}

const rowGrid =
  'grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_11rem_7rem_auto] sm:items-center sm:gap-3';
const headClass = 'hidden text-xs font-medium text-slate-500 sm:block';

function emptyComponent(): SalaryComponent {
  return { name: '', kind: 'DEDUCTION', basis: 'FIXED', value: 0 };
}

/**
 * The named lines a salary is made of: an allowance that adds, or insurance,
 * tax or a loan that takes, each either a fixed amount or a share of the basic
 * salary. The accountant's figures go in here as they are; the app never works
 * out a tax or insurance rate of its own.
 */
export default function SalaryComponentsEditor({
  basicSalary,
  components,
  onChange,
  idPrefix = 'salary line',
  totalsLabel = 'What this salary comes to',
}: SalaryComponentsEditorProps) {
  const currency = useCurrency();
  const totals: SalaryTotals = salaryTotals(basicSalary, components);

  const update = (index: number, patch: Partial<SalaryComponent>) => {
    onChange(
      components.map((component, position) =>
        position === index ? { ...component, ...patch } : component,
      ),
    );
  };

  return (
    <div className="space-y-3">
      <div className={`${rowGrid} border-b border-slate-100 pb-2`}>
        <span className={headClass}>Line</span>
        <span className={headClass}>Adds or takes</span>
        <span className={headClass}>Based on</span>
        <span className={headClass}>Amount</span>
        <span className="hidden sm:block" />
      </div>

      {components.length === 0 ? (
        <p className="text-xs text-slate-500">
          No extra lines yet: the pay is the basic salary alone. Add one for an
          allowance, insurance, tax or a loan.
        </p>
      ) : (
        components.map((component, index) => {
          const amount = componentAmount(component, basicSalary);

          return (
            <div key={index} className={rowGrid}>
              <input
                type="text"
                aria-label={`${idPrefix} ${index + 1} name`}
                placeholder="Social insurance"
                value={component.name}
                maxLength={60}
                onChange={(event) => update(index, { name: event.target.value })}
              />
              <select
                aria-label={`${idPrefix} ${index + 1} adds or takes`}
                value={component.kind}
                onChange={(event) =>
                  update(index, {
                    kind: event.target.value as SalaryComponent['kind'],
                  })
                }
              >
                <option value="EARNING">Adds to the pay</option>
                <option value="DEDUCTION">Takes from the pay</option>
              </select>
              <select
                aria-label={`${idPrefix} ${index + 1} based on`}
                value={component.basis}
                onChange={(event) =>
                  update(index, {
                    basis: event.target.value as SalaryComponent['basis'],
                  })
                }
              >
                <option value="FIXED">A fixed amount</option>
                <option value="PERCENT_OF_BASIC">A % of basic</option>
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max={component.basis === 'PERCENT_OF_BASIC' ? 100 : undefined}
                  aria-label={`${idPrefix} ${index + 1} value`}
                  className="min-w-0 flex-1"
                  value={Number.isFinite(component.value) ? component.value : 0}
                  onChange={(event) =>
                    update(index, { value: event.target.valueAsNumber })
                  }
                />
                <span className="text-xs text-slate-500 sm:hidden">
                  {component.basis === 'PERCENT_OF_BASIC' ? '%' : currency}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span
                  aria-label={`${idPrefix} ${index + 1} amount`}
                  className="text-xs font-medium text-slate-700 sm:w-24 sm:text-right"
                >
                  {formatMoney(amount, currency)}
                  {component.basis === 'PERCENT_OF_BASIC' && (
                    <span className="block text-[11px] font-normal text-slate-400">
                      {percentLabel(component.value)} of basic
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${idPrefix} ${index + 1}`}
                  className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                  onClick={() =>
                    onChange(
                      components.filter((_, position) => position !== index),
                    )
                  }
                >
                  <Trash2Icon className="size-4" />
                </button>
              </div>
            </div>
          );
        })
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="btn-secondary flex items-center gap-1.5 text-xs"
          onClick={() => onChange([...components, emptyComponent()])}
        >
          <PlusIcon className="size-4" /> Add a line
        </button>

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
          <span className="font-medium text-slate-600">{totalsLabel}</span>
          <div className="flex items-center gap-1.5">
            <dt>Added</dt>
            <dd className="font-medium text-slate-800">
              + {formatMoney(totals.earnings, currency)}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>Taken</dt>
            <dd className="font-medium text-slate-800">
              - {formatMoney(totals.deductions, currency)}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>Net</dt>
            <dd className="font-semibold text-slate-900">
              {formatMoney(totals.netSalary, currency)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
