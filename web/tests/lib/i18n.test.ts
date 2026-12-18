import { describe, expect, it } from 'vitest';
import { statusDetail } from '@/lib/approvals';
import { getWorkingHoursDisplay } from '@/lib/attendance';
import { describeClockError } from '@/lib/clock-problems';
import { describeCorrectionRoute, formatHours } from '@/lib/corrections';
import { createDisplay } from '@/lib/i18n/display';
import {
  formatClock,
  formatDayLabel,
  formatDecimal,
  formatDistance,
  formatHoursMinutes,
  formatMonth,
  formatNumber,
} from '@/lib/i18n/format';
import { LOCALES, LOCALE_DIRECTION, isLocale } from '@/lib/i18n/locale';
import { MESSAGES, type MessageKey } from '@/lib/i18n/messages';
import { createTranslator, translate } from '@/lib/i18n/translate';
import { LocationRequestError } from '@/lib/geolocation';
import { describeLocationProof } from '@/lib/location-proof';
import type { AttendanceRecord } from '@/types';

const arabic = createDisplay('ar');
const english = createDisplay('en');

// A message may read the same in both languages only when it holds no word:
// holes such as {year}, digits and punctuation. Hole names are English words in
// themselves, so they are taken out before looking for English words.
const words = (text: string) => text.replace(/\{\w+\}/g, ' ');
const looksUntranslated = (english: string, arabic: string) =>
  english === arabic && /[a-z]{4,}/i.test(words(english));

describe('the dictionaries', () => {
  it('carry the same keys in every language, none of them blank', () => {
    const englishKeys = Object.keys(MESSAGES.en).sort();

    for (const locale of LOCALES) {
      expect(Object.keys(MESSAGES[locale]).sort()).toEqual(englishKeys);
      for (const key of englishKeys) {
        expect(MESSAGES[locale][key as MessageKey].trim(), `${locale}:${key}`).not.toBe('');
      }
    }
  });

  it('never leave a translation as the English word', () => {
    // A copy-paste slip is the likeliest way a screen ends up half English, so
    // the Arabic file may not repeat an English message that has letters. The
    // download name is the one value both languages share on purpose.
    const sharedOnPurpose = new Set([
      'attendance.exportFilename',
      'payslips.exportFileName',
      'employees.exportFileName',
    ]);
    const untranslated = Object.keys(MESSAGES.en).filter((key) => {
      if (sharedOnPurpose.has(key)) return false;
      return looksUntranslated(
        MESSAGES.en[key as MessageKey],
        MESSAGES.ar[key as MessageKey],
      );
    });

    expect(untranslated).toEqual([]);
  });

  it('reads a hole as a value, not as an English word', () => {
    expect(looksUntranslated('{year} · {tier}', '{year} · {tier}')).toBe(false);
    expect(looksUntranslated('Leave balance', 'Leave balance')).toBe(true);
    expect(looksUntranslated('Leave balance', 'رصيد الإجازات')).toBe(false);
  });
});

describe('translate', () => {
  it('fills the holes a message names', () => {
    expect(translate('en', 'clock.since', { time: '09:15 AM' })).toBe('Since 09:15 AM');
    expect(translate('ar', 'clock.since', { time: '٠٩:١٥ ص' })).toBe('منذ ٠٩:١٥ ص');
  });

  it('leaves a hole it has no value for visible instead of writing undefined', () => {
    expect(translate('en', 'clock.since')).toBe('Since {time}');
    expect(translate('en', 'clock.since', { other: 'x' })).toBe('Since {time}');
  });

  it('hands back a translator bound to one language', () => {
    expect(createTranslator('ar')('attendance.title')).toBe('الحضور');
    expect(createTranslator('en')('attendance.title')).toBe('Attendance');
  });
});

describe('locale', () => {
  it('knows which way each language reads', () => {
    expect(LOCALE_DIRECTION).toEqual({ en: 'ltr', ar: 'rtl' });
  });

  it('only accepts a language the app has', () => {
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(null)).toBe(false);
  });
});

describe('dates and numbers', () => {
  const day = new Date(2026, 11, 17, 9, 15, 0);

  it('writes English exactly as the app always has', () => {
    expect(formatDayLabel('en', day)).toBe('Dec 17, 2026');
    expect(formatClock('en', day)).toBe('09:15 AM');
    expect(formatMonth('en', day)).toBe('December 2026');
    expect(formatNumber('en', 8)).toBe('8');
    expect(formatDecimal('en', 8.5)).toBe('8.5');
    expect(formatDistance('en', 420)).toBe('420 m');
    expect(formatDistance('en', 1100)).toBe('1.1 km');
  });

  it('writes Arabic words with Latin digits', () => {
    expect(formatDayLabel('ar', day)).toBe('17 ديسمبر 2026');
    expect(formatClock('ar', day)).toBe('09:15 ص');
    expect(formatMonth('ar', day)).toBe('ديسمبر 2026');
    expect(formatNumber('ar', 8)).toBe('8');
    expect(formatDecimal('ar', 8.5)).toBe('8.5');
    expect(formatDistance('ar', 420)).toBe('420 م');
    expect(formatDistance('ar', 1100)).toBe('1.1 كم');
  });

  it('never writes Arabic-Indic digits, and keeps the Arabic words around them', () => {
    const shown = [
      formatDayLabel('ar', day),
      formatClock('ar', day),
      formatMonth('ar', day),
      formatNumber('ar', 1234),
      formatDecimal('ar', 8.25, 2),
      formatDistance('ar', 1100),
      formatHoursMinutes(arabic, 510),
    ];

    for (const text of shown) {
      expect(text).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
    }
    expect(formatNumber('ar', 1234)).toBe('1,234');
    expect(formatMonth('ar', day)).toContain('ديسمبر');
    expect(formatClock('ar', day)).toContain('ص');
  });

  it('writes working hours in the language of the screen', () => {
    expect(formatHoursMinutes(english, 510)).toBe('8h 30m');
    expect(formatHoursMinutes(arabic, 510)).toBe('8 س 30 د');
    expect(formatHours(8.67)).toBe('8h 40m');
    expect(formatHours(8.67, arabic)).toBe('8 س 40 د');
  });
});

describe('display helpers in Arabic', () => {
  const record: AttendanceRecord = {
    _id: 'a1',
    employeeId: 'e1',
    date: '2026-11-16T00:00:00.000Z',
    checkIn: '2026-11-16T06:30:00.000Z',
    checkOut: '2026-11-16T14:30:00.000Z',
    status: 'PRESENT',
    workingHours: 7.5,
    dayType: 'Full Day',
  };

  it('names the day type and the hours', () => {
    expect(getWorkingHoursDisplay(record, arabic)).toBe('7 س 30 د');
    expect(getWorkingHoursDisplay(record)).toBe('7h 30m');
  });

  it('describes where a check-in happened', () => {
    const proof = {
      status: 'INSIDE' as const,
      workplaceName: 'Main Office',
      distanceMeters: 420,
      accuracyMeters: 12,
    };

    expect(describeLocationProof(proof, arabic)).toBe('Main Office · 420 م');
    expect(
      describeLocationProof({ ...proof, status: 'OUTSIDE' as const }, arabic),
    ).toBe('بعيد عن Main Office · 420 م');
    expect(describeLocationProof(null, arabic)).toBeNull();
  });

  it('says who is going to review a correction', () => {
    expect(
      describeCorrectionRoute({ data: [{ name: 'Mona Hassan', position: 'Lead' }], needsAdmin: false }, arabic),
    ).toBe('سيراجع Mona Hassan هذا الطلب.');
    expect(describeCorrectionRoute({ data: [], needsAdmin: true }, arabic)).toBe(
      'ليس لديك مدير، لذلك سيراجع أحد مديري النظام الطلب.',
    );
  });

  it('says what a leave request is waiting for', () => {
    const waiting = {
      status: 'PENDING' as const,
      approvals: [
        { level: 1, approverName: 'Mona Hassan', approverPosition: 'Lead', status: 'PENDING' as const, decidedAt: null, note: null, auto: false },
      ],
    };

    expect(statusDetail(waiting, arabic)).toBe('بانتظار Mona Hassan');
    expect(statusDetail(waiting)).toBe('Waiting for Mona Hassan');
  });

  it('explains a device problem in Arabic and keeps a server sentence as it came', () => {
    expect(describeClockError(new LocationRequestError('PERMISSION_DENIED'), arabic).title).toBe(
      'الوصول إلى الموقع محظور',
    );
    expect(describeClockError(new Error('boom'), arabic)).toEqual({
      title: 'تعذر تسجيل حضورك',
      detail: 'boom',
    });
  });
});
