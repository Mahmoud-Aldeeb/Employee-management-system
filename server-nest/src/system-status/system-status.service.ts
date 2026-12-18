import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { readFile } from 'fs/promises';
import type { Connection } from 'mongoose';
import { randomBytes } from 'crypto';
import { unlink, writeFile } from 'fs/promises';
import path from 'path';
import { DocumentStorageService } from '../documents/document-storage.service.js';
import { HealthService } from '../health/health.service.js';
import { MailService } from '../mail/mail.service.js';
import { HeartbeatsService, type HeartbeatView } from './heartbeats.service.js';
import {
  SCHEDULES,
  hoursSince,
  mailConfigured,
  mailStatus,
  missingMailSettings,
  scheduleStatus,
  type MailSettings,
  type StatusLevel,
} from './system-status.rules.js';

/**
 * What a row says, as a code and its values, so the screen writes the sentence
 * in its own language instead of showing English inside an Arabic page.
 */
export type StatusCode =
  | 'unconfigured'
  | 'never'
  | 'failed'
  | 'late'
  | 'ok'
  | 'up'
  | 'down';

export interface StatusRow {
  key: string;
  level: StatusLevel;
  code: StatusCode;
  values: Record<string, string | number>;
  ranAt: string | null;
}

export interface SystemStatusReport {
  email: StatusRow;
  jobs: StatusRow[];
  database: StatusRow;
  storage: StatusRow;
  app: {
    version: string;
    commit: string;
    environment: string;
    demoMode: boolean;
    uptimeSeconds: number;
  };
  checkedAt: string;
}

/** `documents` for `/srv/app/var/documents`, without the rest of the path. */
function folderName(folder: string) {
  return path.basename(folder) || folder;
}

@Injectable()
export class SystemStatusService {
  private readonly logger = new Logger(SystemStatusService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
    private readonly health: HealthService,
    private readonly mail: MailService,
    private readonly storage: DocumentStorageService,
    private readonly heartbeats: HeartbeatsService,
  ) {}

  async report(): Promise<SystemStatusReport> {
    const beats = await this.heartbeats.all();
    const now = new Date();
    const [database, storage] = await Promise.all([
      this.databaseRow(),
      this.storageRow(),
    ]);

    return {
      email: this.emailRow(beats.get('mail'), now),
      jobs: SCHEDULES.map((schedule) =>
        this.jobRow(schedule.key, schedule.everyHours, schedule.at, beats.get(schedule.key), now),
      ),
      database,
      storage,
      app: {
        version: await this.version(),
        commit: this.config.get<string>('VERCEL_GIT_COMMIT_SHA') ?? 'unknown',
        environment:
          this.config.get<string>('VERCEL_ENV') ??
          this.config.get<string>('NODE_ENV') ??
          'unknown',
        demoMode: this.config.get<boolean>('DEMO_MODE') === true,
        uptimeSeconds: Math.round(process.uptime()),
      },
      checkedAt: now.toISOString(),
    };
  }

  /** Sends one email to the owner's own address and says how it went. */
  async sendTestEmail(to: string) {
    const missing = missingMailSettings(this.mailSettings());
    if (missing.length > 0) {
      return {
        sent: false,
        error: `Email is not configured. Missing: ${missing.join(', ')}`,
      };
    }

    try {
      await this.mail.send({
        to,
        subject: 'Instinct test email',
        html: '<p>This is a test email from the system status panel. If you can read it, email is working.</p>',
        kind: 'reminder',
      });
      return { sent: true, error: null };
    } catch (error) {
      return { sent: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  /** What email would be sent with, read from the environment, never shown. */
  private mailSettings(): MailSettings {
    return {
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      user: this.config.get<string>('SMTP_USER'),
      pass: this.config.get<string>('SMTP_PASS'),
      sender: this.config.get<string>('SENDER_EMAIL'),
    };
  }

  private emailRow(heartbeat: HeartbeatView | undefined, now: Date): StatusRow {
    const settings = this.mailSettings();
    const configured = mailConfigured(settings);
    const level = mailStatus(configured, heartbeat);

    const sender = settings.sender ?? '';

    if (!configured) {
      return {
        key: 'email',
        level: 'problem',
        code: 'unconfigured',
        values: { missing: missingMailSettings(settings).join(', ') },
        ranAt: null,
      };
    }
    if (!heartbeat) {
      return {
        key: 'email',
        level: 'unknown',
        code: 'never',
        values: { sender },
        ranAt: null,
      };
    }
    if (heartbeat.outcome === 'failed') {
      return {
        key: 'email',
        level,
        code: 'failed',
        values: { sender, error: heartbeat.detail },
        ranAt: heartbeat.ranAt.toISOString(),
      };
    }
    return {
      key: 'email',
      level,
      code: 'ok',
      values: { sender, hours: hoursSince(heartbeat, now) },
      ranAt: heartbeat.ranAt.toISOString(),
    };
  }

  private jobRow(
    key: string,
    everyHours: number,
    at: string,
    heartbeat: HeartbeatView | undefined,
    now: Date,
  ): StatusRow {
    const level = scheduleStatus(heartbeat, everyHours, now);
    const base = { key, level };

    if (!heartbeat) {
      return { ...base, level: 'unknown', code: 'never', values: { at }, ranAt: null };
    }

    const hours = hoursSince(heartbeat, now);
    const ranAt = heartbeat.ranAt.toISOString();
    if (heartbeat.outcome === 'failed') {
      return {
        ...base,
        code: 'failed',
        values: { hours, error: heartbeat.detail },
        ranAt,
      };
    }
    if (level === 'warning') {
      return { ...base, code: 'late', values: { hours, at }, ranAt };
    }
    return { ...base, code: 'ok', values: { hours }, ranAt };
  }

  private async databaseRow(): Promise<StatusRow> {
    const started = Date.now();
    const report = await this.health.check();
    const ms = Date.now() - started;

    const up = report.checks.database === 'up';
    return {
      key: 'database',
      level: up ? 'ok' : 'problem',
      code: up ? 'up' : 'down',
      values: { ms },
      ranAt: report.timestamp,
    };
  }

  private async storageRow(): Promise<StatusRow> {
    const folder = this.storage.folder;
    const probe = `.probe-${randomBytes(4).toString('hex')}`;
    const started = Date.now();

    try {
      await writeFile(path.join(folder, probe), 'ok', { flag: 'wx' });
      await unlink(path.join(folder, probe));
      return {
        key: 'storage',
        level: 'ok',
        code: 'up',
        values: { folder: folderName(folder), ms: Date.now() - started },
        ranAt: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.warn(`Document storage is not writable: ${String(error)}`);
      return {
        key: 'storage',
        level: 'problem',
        code: 'down',
        values: { folder: folderName(folder) },
        ranAt: new Date().toISOString(),
      };
    }
  }

  private async version() {
    try {
      const raw = await readFile(
        path.resolve(process.cwd(), 'package.json'),
        'utf8',
      );
      return (JSON.parse(raw) as { version?: string }).version ?? 'unknown';
    } catch {
      return 'unknown';
    }
  }
}
