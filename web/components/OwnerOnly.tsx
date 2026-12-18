'use client';

import { useLocaleRouter as useRouter } from '@/components/i18n/use-locale-router';
import { useEffect, type ReactNode } from 'react';
import { useSession } from '@/hooks/use-auth';
import Loading from './Loading';

/**
 * A few screens belong to the company owner alone: the owner is the one admin
 * account that cannot be removed or have a permission taken away, so what it
 * keeps is not a permission another admin could be granted. The API refuses
 * everyone else too; this only keeps the page from opening for them.
 */
export default function OwnerOnly({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: user } = useSession();
  const isOwner = user?.role === 'ADMIN' && user.isOwnerAdmin === true;

  useEffect(() => {
    if (user && !isOwner) router.replace('/dashboard');
  }, [user, isOwner, router]);

  if (!isOwner) return <Loading fullScreen={false} />;

  return <>{children}</>;
}
