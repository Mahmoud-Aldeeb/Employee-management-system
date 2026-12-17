'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import SalaryComponentsEditor from '@/components/salary/SalaryComponentsEditor';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useCreatePayslip } from '@/hooks/use-payslips';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import {
  componentProblem,
  legacyComponents,
  toStoredComponents,
} from '@/lib/salary';
import type { DirectoryEntry, SalaryComponent, SalarySummary } from '@/types';

const amount = z.number({ error: 'Enter a valid number' }).min(0, 'Must be 0 or more');

const payslipSchema = z.object({
  employeeId: z.string().min(1, 'Select an employee'),
  month: z.number().int().min(1).max(12),
  year: z.number({ error: 'Enter a valid year' }).int().min(2000).max(2100),
  basicSalary: amount,
});

type PayslipValues = z.infer<typeof payslipSchema>;

function getDefaultValues(): PayslipValues {
  const now = new Date();
  return {
    employeeId: '',
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    basicSalary: 0,
  };
}

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

interface GeneratePayslipModalProps {
  open: boolean;
  onClose: () => void;
  employees: DirectoryEntry[];
}

export default function GeneratePayslipModal({
  open,
  onClose,
  employees,
}: GeneratePayslipModalProps) {
  const createPayslip = useCreatePayslip();
  const [components, setComponents] = useState<SalaryComponent[]>([]);
  const [salaryError, setSalaryError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<PayslipValues>({
    resolver: zodResolver(payslipSchema),
    defaultValues: getDefaultValues(),
  });

  const basicSalary = useWatch({ control, name: 'basicSalary' });
  const safe = (value: number) => (Number.isFinite(value) ? value : 0);


  const fillFromEmployee = async (employeeId: string) => {
    if (!employeeId) return;

    try {
      const { data: salary } = await api.get<SalarySummary>(
        `/employees/${employeeId}/salary`,
      );
      if (getValues('employeeId') !== employeeId) return;

      setValue('basicSalary', salary.basicSalary, { shouldValidate: true });
      setComponents(
        salary.components?.length
          ? toStoredComponents(salary.components)
          : legacyComponents(salary.allowances ?? 0, salary.deductions ?? 0),
      );
      setSalaryError(null);
    } catch {
      toast.error('Could not load the current salary. Enter the amounts manually.');
    }
  };


  const handleClose = () => {
    reset(getDefaultValues());
    setComponents([]);
    setSalaryError(null);
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    const problem = componentProblem(components);
    if (problem) {
      setSalaryError(problem);
      return;
    }

    try {
      await createPayslip.mutateAsync({
        ...values,
        components: toStoredComponents(components),
      });
      toast.success('Payslip generated');
      handleClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <Modal open={open} onClose={handleClose} title="Generate Monthly Payslip" maxWidth="max-w-lg">
      <form onSubmit={onSubmit} noValidate className="space-y-4 text-sm text-slate-700">
        <Field label="Employee" htmlFor="employeeId" error={errors.employeeId?.message}>
          <select
            id="employeeId"
            {...register('employeeId', {
              onChange: (event: { target: { value: string } }) => {
                void fillFromEmployee(event.target.value);
              },
            })}
          >
            <option value="">Select employee</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.firstName} {employee.lastName} ({employee.position})
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Month" htmlFor="month" error={errors.month?.message}>
            <select id="month" {...register('month', { valueAsNumber: true })}>
              {MONTHS.map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Year" htmlFor="year" error={errors.year?.message}>
            <input
              id="year"
              type="number"
              inputMode="numeric"
              {...register('year', { valueAsNumber: true })}
            />
          </Field>
        </div>

        <Field label="Basic Salary" htmlFor="basicSalary" error={errors.basicSalary?.message}>
          <input
            id="basicSalary"
            type="number"
            inputMode="decimal"
            step="any"
            placeholder="5000"
            {...register('basicSalary', { valueAsNumber: true })}
          />
        </Field>

        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-600">Salary lines</p>
          <SalaryComponentsEditor
            basicSalary={safe(basicSalary)}
            components={components}
            onChange={(next) => {
              setComponents(next);
              setSalaryError(null);
            }}
            idPrefix="payslip line"
            totalsLabel="This payslip"
          />
          {salaryError && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {salaryError}
            </p>
          )}
        </div>

        <p className="text-xs text-slate-400">
          Amounts are filled from the employee&apos;s current salary. You can adjust them before generating.
        </p>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={handleClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={createPayslip.isPending}
            className="btn-primary flex items-center justify-center disabled:opacity-50"
          >
            {createPayslip.isPending && <Loader2Icon className="mr-2 size-4 animate-spin" />}
            Generate
          </button>
        </div>
      </form>
    </Modal>
  );
}