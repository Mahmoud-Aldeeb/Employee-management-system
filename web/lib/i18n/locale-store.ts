'use client';

import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_DIRECTION,
  LOCALE_STORAGE_KEY,
  isLocale,
  type Locale,
} from './locale';

/**
 * The chosen language, kept in `localStorage` so it survives a reload and is
 * shared by every tab.
 *
 * It is read lazily rather than at import time: the same module is loaded on
 * the server, where there is no `localStorage`.
 */
const listeners = new Set<() => void>();

let cached: Locale | null = null;

function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    // A browser with storage turned off still gets a working app, in English.
    return DEFAULT_LOCALE;
  }
}

export function getLocaleSnapshot(): Locale {
  cached ??= typeof window === 'undefined' ? DEFAULT_LOCALE : readStoredLocale();
  return cached;
}

/** The server has no storage to read, so it always renders English. */
export function getServerLocaleSnapshot(): Locale {
  return DEFAULT_LOCALE;
}

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeToLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLocale(next: Locale) {
  cached = next;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    // The server reads this one before it renders, so a cold visit lands in the
    // same language the reader left the app in.
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Not being able to remember the choice is not worth failing the switch.
  }
  applyDocumentLocale(next);
  notify();
}

/**
 * Writes the language and its direction onto `<html>`, which is what makes
 * `dir="rtl"` reach every logical style and every native control.
 */
export function applyDocumentLocale(locale: Locale) {
  const root = document.documentElement;
  root.lang = locale;
  root.dir = LOCALE_DIRECTION[locale];
  root.dataset.locale = locale;
}

/** A change made in another tab arrives here as a storage event. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== LOCALE_STORAGE_KEY) return;
    cached = isLocale(event.newValue) ? event.newValue : DEFAULT_LOCALE;
    applyDocumentLocale(cached);
    notify();
  });
}
