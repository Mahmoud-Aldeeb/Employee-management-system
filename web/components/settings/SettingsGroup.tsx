'use client';

import { ChevronDownIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface SettingsGroupProps {
  title: string;
  children: ReactNode;
}

/**
 * One labelled block of a long form. Open to begin with, and a press on the
 * heading folds it away so a phone can scroll past five groups as five lines.
 */
export default function SettingsGroup({ title, children }: SettingsGroupProps) {
  const [open, setOpen] = useState(true);

  return (
    <section className="border-t border-slate-100 pt-5 first:border-0 first:pt-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 text-start text-sm font-semibold text-slate-900"
      >
        {title}
        <ChevronDownIcon
          className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="mt-4">{children}</div>}
    </section>
  );
}
