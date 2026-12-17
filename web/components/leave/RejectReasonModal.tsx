'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import type { Translator } from '@/lib/i18n/translate';

function buildSchema(t: Translator) {
  return z.object({
    note: z
      .string()
      .trim()
      .min(1, t('reject.error.required'))
      .max(300, t('reject.error.tooLong')),
  });
}

type RejectValues = z.infer<ReturnType<typeof buildSchema>>;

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
  const { t } = useDisplay();
  const schema = useMemo(() => buildSchema(t), [t]);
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
      title={t('reject.title')}
      subtitle={subtitle}
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} noValidate className="space-y-5 text-sm text-slate-700">
        <Field label={t('reject.reason')} htmlFor="rejectNote" error={errors.note?.message}>
          <textarea
            id="rejectNote"
            rows={3}
            placeholder={t('reject.placeholder')}
            className="resize-none"
            {...register('note')}
          />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className="btn-secondary flex-1">
            {t('reject.cancel')}
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-rose-600 px-5 py-2.5 text-sm text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
          >
            {pending && <Loader2Icon className="size-4 animate-spin" />}
            {t('reject.submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
