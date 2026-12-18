import { describe, expect, it } from 'vitest';
import {
  localeFromPath,
  negotiateLocale,
  stripLocale,
  withLocale,
} from '@/lib/i18n/paths';

describe('the language in the address', () => {
  it('puts the language in front of a path', () => {
    expect(withLocale('ar', '/payslips')).toBe('/ar/payslips');
    expect(withLocale('en', '/leave')).toBe('/en/leave');
    expect(withLocale('ar', '/')).toBe('/ar');
  });

  it('keeps the query and the hash', () => {
    expect(withLocale('ar', '/payslips?page=2')).toBe('/ar/payslips?page=2');
    expect(withLocale('ar', '/leave#history')).toBe('/ar/leave#history');
  });

  it('leaves a path that already carries one, a hash, or another site alone', () => {
    expect(withLocale('ar', '/en/payslips')).toBe('/en/payslips');
    expect(withLocale('ar', '#section')).toBe('#section');
    expect(withLocale('ar', 'https://example.test/x')).toBe('https://example.test/x');
    expect(withLocale('ar', 'mailto:hr@example.test')).toBe('mailto:hr@example.test');
    expect(withLocale('ar', '')).toBe('');
  });

  it('reads the language off a path and takes it back off', () => {
    expect(localeFromPath('/ar/payslips')).toBe('ar');
    expect(localeFromPath('/en')).toBe('en');
    expect(localeFromPath('/payslips')).toBeNull();
    expect(localeFromPath('/arabic/payslips')).toBeNull();
    expect(stripLocale('/ar/payslips')).toBe('/payslips');
    expect(stripLocale('/ar')).toBe('/');
    expect(stripLocale('/payslips')).toBe('/payslips');
  });
});

describe('choosing a language for a visitor', () => {
  it('keeps the language they chose last time', () => {
    expect(negotiateLocale('en-US,en;q=0.9', 'ar')).toBe('ar');
    expect(negotiateLocale(null, 'en')).toBe('en');
  });

  it('falls back to what the browser asks for, in its own order', () => {
    expect(negotiateLocale('ar-EG,ar;q=0.9,en;q=0.8')).toBe('ar');
    expect(negotiateLocale('en-GB,en;q=0.9,ar;q=0.5')).toBe('en');
    expect(negotiateLocale('fr-FR,ar;q=0.4')).toBe('ar');
  });

  it('speaks English when it cannot tell', () => {
    expect(negotiateLocale(null)).toBe('en');
    expect(negotiateLocale('fr-FR,de;q=0.8')).toBe('en');
    expect(negotiateLocale('', 'fr')).toBe('en');
  });
});
