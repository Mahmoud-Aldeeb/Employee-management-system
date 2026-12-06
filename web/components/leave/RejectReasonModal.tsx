'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';

const schema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'Please give a reason')
    .max(300, 'Use 300 characters or fewer'),
});

type RejectValues = z.infer<typeof schema>;

interface RejectReasonModalProps {
  open: boolean;
  subtitle?: string;
  pending: boolean;
  onSubmit: (note: string) => Promise<boolean>;
  onClose: () => void;
}

export default function RejectReasonModal({
  open,
  subtitle,
  pending,
  onSubmit,
  onClose,
}: RejectReasonModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RejectValues>({
    resolver: zodResolver(schema),
    defaultValues: { note: '' },
  });

  const handleClose = () => {
    reset();
    onClose();
  };

  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values.note)) handleClose();
  });

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Reject request"
      subtitle={subtitle}
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} noValidate className="space-y-5 text-sm text-slate-700">
        <Field label="Reason" htmlFor="rejectNote" error={errors.note?.message}>
          <textarea
            id="rejectNote"
            rows={3}
            placeholder="Tell the employee why the request cannot go ahead..."
            className="resize-none"
            {...register('note')}
          />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-rose-600 px-5 py-2.5 text-sm text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
          >
            {pending && <Loader2Icon className="size-4 animate-spin" />}
            Reject request
          </button>
        </div>
      </form>
    </Modal>
  );
}
