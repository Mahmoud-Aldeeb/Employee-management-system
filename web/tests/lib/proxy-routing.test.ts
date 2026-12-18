import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '@/proxy';

function visit(path: string, options: { language?: string; cookies?: Record<string, string> } = {}) {
  const request = new NextRequest(`http://localhost:3100${path}`, {
    headers: options.language ? { 'accept-language': options.language } : {},
  });
  for (const [name, value] of Object.entries(options.cookies ?? {})) {
    request.cookies.set(name, value);
  }
  return proxy(request);
}

const signedIn = { cookies: { session_active: '1' } };

describe('the proxy puts the language in the address', () => {
  it('sends a visitor with no language to the one they chose', () => {
    const response = visit('/attendance', {
      language: 'en-US,en;q=0.9',
      cookies: { 'ems.locale': 'ar' },
    });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3100/ar/attendance');
  });

  it('sends the root to the browser’s language when nothing is remembered', () => {
    const response = visit('/', { language: 'ar-EG,ar;q=0.9' });

    expect(response.headers.get('location')).toBe('http://localhost:3100/ar');
  });

  it('keeps the query string when it moves the language in', () => {
    const response = visit('/payslips?page=2', { language: 'ar' });

    expect(response.headers.get('location')).toBe(
      'http://localhost:3100/ar/payslips?page=2',
    );
  });

  it('leaves a path that already carries a language alone', () => {
    const response = visit('/ar/payslips', { language: 'en', ...signedIn });

    expect(response.headers.get('location')).toBeNull();
  });

  it('sends a visitor with no session to the login page in their language', () => {
    const response = visit('/ar/payslips', { language: 'ar' });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3100/ar/login');
  });

  it('lets a signed-in visitor into a private page', () => {
    const response = visit('/en/settings', signedIn);

    expect(response.headers.get('location')).toBeNull();
  });

  it('keeps the language of the link, not the browser, when it sends someone to sign in', () => {
    const response = visit('/ar/payslips', { language: 'en-US,en;q=0.9' });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3100/ar/login');
  });

  it('sends an English link to the English sign-in page even in an Arabic browser', () => {
    const response = visit('/en/settings', { language: 'ar-EG,ar;q=0.9' });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3100/en/login');
  });

  it('keeps the language of the link when a remembered choice disagrees', () => {
    const response = visit('/ar/leave', {
      language: 'en',
      cookies: { 'ems.locale': 'en' },
    });

    expect(response.headers.get('location')).toBe('http://localhost:3100/ar/login');
  });
});
