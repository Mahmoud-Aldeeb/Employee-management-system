import { ENGLISH_DISPLAY, type Display } from '@/lib/i18n/display';
import { formatDistance as formatDistanceFor } from '@/lib/i18n/format';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/locale';
import type { LocationProof } from '@/types';

export function formatDistance(meters: number, locale: Locale = DEFAULT_LOCALE) {
  return formatDistanceFor(locale, meters);
}

export function describeLocationProof(
  proof: LocationProof | null | undefined,
  display: Display = ENGLISH_DISPLAY,
) {
  if (!proof) return null;
  if (proof.status === 'UNVERIFIED') return display.t('location.notVerified');

  const place = proof.workplaceName ?? display.t('location.workplace');
  const distance =
    proof.distanceMeters === null
      ? ''
      : ` · ${formatDistanceFor(display.locale, proof.distanceMeters)}`;

  return proof.status === 'INSIDE'
    ? `${place}${distance}`
    : display.t('location.away', { place, distance });
}
