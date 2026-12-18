import { describe, expect, it } from 'vitest';
import {
  DAILY_GRACE_HOURS,
  hoursSince,
  mailConfigured,
  mailStatus,
  scheduleStatus,
} from '../src/system-status/system-status.rules.js';

const NOW = new Date('2026-12-18T08:00:00.000Z');
const hoursAgo = (hours: number) =>
  new Date(NOW.getTime() - hours * 3_600_000);

const beat = (
  hours: number,
  outcome: 'ok' | 'failed' | 'skipped' = 'ok',
) => ({ ranAt: hoursAgo(hours), outcome, detail: '' });

describe('scheduleStatus', () => {
  it('says unknown for a job that has never run', () => {
    expect(scheduleStatus(undefined, 24, NOW)).toBe('unknown');
  });

  it('calls a job that failed last time a problem', () => {
    expect(scheduleStatus(beat(1, 'failed'), 24, NOW)).toBe('problem');
  });

  it('gives a daily job a margin past its cycle', () => {
    expect(scheduleStatus(beat(25), 24, NOW)).toBe('ok');
    expect(scheduleStatus(beat(DAILY_GRACE_HOURS + 1), 24, NOW)).toBe('warning');
  });
});

describe('hoursSince', () => {
  it('counts whole hours and never goes negative', () => {
    expect(hoursSince(beat(5), NOW)).toBe(5);
    expect(hoursSince(beat(0.5), NOW)).toBe(0);
    expect(hoursSince({ ...beat(0), ranAt: new Date(NOW.getTime() + 60_000) }, NOW)).toBe(0);
  });
});

describe('mailConfigured', () => {
  it('needs every part of the connection and a sender', () => {
    const full = {
      host: 'smtp.example.com',
      port: 587,
      user: 'user',
      pass: 'pass',
      sender: 'hr@example.com',
    };

    expect(mailConfigured(full)).toBe(true);
    expect(mailConfigured({ ...full, pass: undefined })).toBe(false);
    expect(mailConfigured({ ...full, sender: '' })).toBe(false);
    expect(mailConfigured({})).toBe(false);
  });
});

describe('mailStatus', () => {
  it('is a problem when the connection is incomplete, whatever the history', () => {
    expect(mailStatus(false, beat(1))).toBe('problem');
  });

  it('follows the last attempt once it is configured', () => {
    expect(mailStatus(true, undefined)).toBe('unknown');
    expect(mailStatus(true, beat(1))).toBe('ok');
    expect(mailStatus(true, beat(1, 'failed'))).toBe('problem');
  });
});
