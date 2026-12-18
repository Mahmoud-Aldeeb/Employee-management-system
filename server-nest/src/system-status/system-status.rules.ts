/** How a row on the panel stands, in one word the owner can act on. */
export type StatusLevel = 'ok' | 'warning' | 'problem' | 'unknown';

/** A job that runs once a day is late once a whole cycle and a margin pass. */
export const DAILY_GRACE_HOURS = 26;

export interface Schedule {
  key: string;
  /** The name the owner reads. */
  name: string;
  /** Cairo time, `HH:MM`, when it is meant to run. */
  at: string;
  everyHours: number;
}

export const SCHEDULES: readonly Schedule[] = [
  { key: 'absence-marking-cron', name: 'Absence marking', at: '00:10', everyHours: 24 },
  { key: 'attendance-reminder-cron', name: 'Attendance reminder', at: '11:30', everyHours: 24 },
  { key: 'demo-reset', name: 'Demo reset', at: '03:00', everyHours: 24 },
];

export interface HeartbeatInput {
  ranAt: Date;
  outcome: 'ok' | 'failed' | 'skipped';
  detail: string;
}

/**
 * Where a scheduled job stands: never run, failed last time, late, or fine.
 * The comparison is against the job's own cycle, not the clock time of day, so
 * a nightly job that ran at 00:11 is not called late at 00:30.
 */
export function scheduleStatus(
  heartbeat: HeartbeatInput | undefined,
  everyHours: number,
  now: Date,
): StatusLevel {
  if (!heartbeat) return 'unknown';
  if (heartbeat.outcome === 'failed') return 'problem';

  const hours = (now.getTime() - heartbeat.ranAt.getTime()) / 3_600_000;
  if (hours > everyHours + 2) return 'warning';
  return 'ok';
}

/** Hours since a heartbeat, rounded down, for the line under the row. */
export function hoursSince(heartbeat: HeartbeatInput, now: Date) {
  return Math.max(0, Math.floor((now.getTime() - heartbeat.ranAt.getTime()) / 3_600_000));
}

export interface MailSettings {
  host?: string;
  port?: number | string;
  user?: string;
  pass?: string;
  sender?: string;
}

/** Whether the mail service has everything it needs to send at all. */
export function missingMailSettings(settings: MailSettings): string[] {
  return [
    settings.host ? null : 'SMTP_HOST',
    settings.port ? null : 'SMTP_PORT',
    settings.user ? null : 'SMTP_USER',
    settings.pass ? null : 'SMTP_PASS',
    settings.sender ? null : 'SENDER_EMAIL',
  ].filter((name): name is string => Boolean(name));
}

export function mailConfigured(settings: MailSettings) {
  return missingMailSettings(settings).length === 0;
}

/** What the panel says about email, from the last attempt and the settings. */
export function mailStatus(
  configured: boolean,
  heartbeat: HeartbeatInput | undefined,
): StatusLevel {
  if (!configured) return 'problem';
  if (!heartbeat) return 'unknown';
  if (heartbeat.outcome === 'failed') return 'problem';
  return 'ok';
}
