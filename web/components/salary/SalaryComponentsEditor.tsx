'use client';

import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useCurrency } from '@/components/CurrencyProvider';
import { useDisplay } from '@/components/i18n/LocaleProvider';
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

/**
 * A line is a small block of its own: the name and its delete button on one
 * row, then the four figures two to a row. Fixed column tracks used to make the
 * table wider than the dialog it opens in, which pushed the name field and the
 * amount outside it; nothing here has a width the dialog cannot give.
 */
const lineBox = 'rounded-lg border border-slate-100 p-2';
const figureGrid = 'mt-2 grid grid-cols-2 gap-2 sm:items-center sm:gap-2.5';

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
  const { locale, t } = useDisplay();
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
      {components.length === 0 ? (
        <p className="text-xs text-slate-500">
          {t('salaryLines.empty')}
        </p>
      ) : (
        components.map((component, index) => {
          const amount = componentAmount(component, basicSalary);

          const lineLabel =
            locale === 'ar'
              ? `${t('salaryLines.line')} ${index + 1}`
              : `${idPrefix} ${index + 1}`;

          return (
            <div key={index} className={lineBox}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  className="min-w-0 flex-1"
                  aria-label={`${lineLabel} ${t('salaryLines.field.name')}`}
                  placeholder={t('salaryLines.namePlaceholder')}
                  value={component.name}
                  maxLength={60}
                  onChange={(event) => update(index, { name: event.target.value })}
                />
                <button
                  type="button"
                  aria-label={t('salaryLines.remove', { line: lineLabel })}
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
              <div className={figureGrid}>
              <select
                className="min-w-0"
                aria-label={`${lineLabel} ${t('salaryLines.field.addsOrTakes')}`}
                value={component.kind}
                onChange={(event) =>
                  update(index, {
                    kind: event.target.value as SalaryComponent['kind'],
                  })
                }
              >
                <option value="EARNING">{t('salaryLines.adds')}</option>
                <option value="DEDUCTION">{t('salaryLines.takes')}</option>
              </select>
              <select
                className="min-w-0"
                aria-label={`${lineLabel} ${t('salaryLines.field.basedOn')}`}
                value={component.basis}
                onChange={(event) =>
                  update(index, {
                    basis: event.target.value as SalaryComponent['basis'],
                  })
                }
              >
                <option value="FIXED">{t('salaryLines.basisFixed')}</option>
                <option value="PERCENT_OF_BASIC">{t('salaryLines.basisPercent')}</option>
              </select>
              <div className="flex min-w-0 items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max={component.basis === 'PERCENT_OF_BASIC' ? 100 : undefined}
                  aria-label={`${lineLabel} ${t('salaryLines.field.value')}`}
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
                <span
                  aria-label={`${lineLabel} ${t('salaryLines.field.amount')}`}
                  className="self-center text-xs font-medium text-slate-700"
                >
                  {formatMoney(amount, currency)}
                  {component.basis === 'PERCENT_OF_BASIC' && (
                    <span className="block text-[11px] font-normal text-slate-400">
                      {t('salaryLines.percentOfBasic', {
                        percent: percentLabel(component.value),
                      })}
                    </span>
                  )}
                </span>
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
          <PlusIcon className="size-4" /> {t('salaryLines.add')}
        </button>

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
          <span className="font-medium text-slate-600">{totalsLabel}</span>
          <div className="flex items-center gap-1.5">
            <dt>{t('salaryLines.added')}</dt>
            <dd className="font-medium text-slate-800">
              + {formatMoney(totals.earnings, currency)}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>{t('salaryLines.taken')}</dt>
            <dd className="font-medium text-slate-800">
              - {formatMoney(totals.deductions, currency)}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>{t('salaryLines.net')}</dt>
            <dd className="font-semibold text-slate-900">
              {formatMoney(totals.netSalary, currency)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
