'use client';

import NextLink from 'next/link';
import type { ComponentProps } from 'react';
import { withLocale } from '@/lib/i18n/paths';
import { useLocale } from './LocaleProvider';

/**
 * A link that always carries the language it was written in, so a reader who
 * is in Arabic stays in Arabic wherever they click.
 */
export default function LocaleLink({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const { locale } = useLocale();
  const target = typeof href === 'string' ? withLocale(locale, href) : href;

  return <NextLink href={target} {...rest} />;
}
