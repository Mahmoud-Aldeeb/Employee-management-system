import { describe, expect, it } from 'vitest';
import { PAGE_TITLES, pageTitle } from '@/lib/i18n/page-titles';

describe('the word in the browser tab', () => {
  it('is the page\'s English word for an English reader', () => {
    expect(pageTitle('en', 'Payslips')).toBe('Payslips');
    expect(pageTitle('en', 'Sign in')).toBe('Sign in');
  });

  it('is Arabic for an Arabic reader', () => {
    expect(pageTitle('ar', 'Payslips')).toBe('كشوف المرتب');
    expect(pageTitle('ar', 'Attendance')).toBe('الحضور');
  });

  it('has an Arabic word for every page, none left in English', () => {
    for (const [english, arabic] of Object.entries(PAGE_TITLES)) {
      expect(arabic.trim(), english).not.toBe('');
      expect(arabic, english).not.toBe(english);
      expect(arabic).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it('falls back to the English word for a page it does not know', () => {
    expect(pageTitle('ar', 'Unknown page')).toBe('Unknown page');
  });
});
