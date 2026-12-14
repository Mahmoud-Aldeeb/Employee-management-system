import { ShieldAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface PermissionNoticeProps {
  title: string;
  children: ReactNode;
}

export default function PermissionNotice({ title, children }: PermissionNoticeProps) {
  return (
    <div className="card mx-auto max-w-lg p-6 text-center">
      <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-amber-50">
        <ShieldAlertIcon className="size-5 text-amber-600" />
      </div>
      <p className="font-medium text-slate-900">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{children}</p>
    </div>
  );
}
