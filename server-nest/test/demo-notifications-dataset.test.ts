import { describe, expect, it } from 'vitest';
import { buildDemoDataset } from '../src/demo/demo-dataset.js';
import { NotificationType } from '../src/notifications/notification.types.js';

const NOW = new Date('2026-11-21T10:00:00.000Z');
const PASSWORD_HASH = 'secret-hash-value';
const DAY_MS = 86_400_000;

const dataset = buildDemoDataset({ now: NOW, passwordHash: PASSWORD_HASH });
const adminId = dataset.users[0]._id;
const salmaId = dataset.employees[0].userId;
const forUser = (id: typeof adminId) =>
  dataset.notifications.filter((item) => item.userId.equals(id));
const unread = (items: typeof dataset.notifications) =>
  items.filter((item) => item.readAt === null);

describe('demo notifications', () => {
  it('belong to the demo employee only', () => {
    expect(forUser(salmaId)).toHaveLength(dataset.notifications.length);
    expect(forUser(adminId)).toHaveLength(0);
  });

  it('give the demo employee the requests waiting for them, their decisions and a new payslip', () => {
    const items = forUser(salmaId);

    expect(items.map((item) => item.type).sort()).toEqual([
      NotificationType.CORRECTION_DECIDED,
      NotificationType.CORRECTION_REQUESTED,
      NotificationType.CORRECTION_REQUESTED,
      NotificationType.LEAVE_DECIDED,
      NotificationType.LEAVE_REQUESTED,
      NotificationType.LEAVE_REQUESTED,
      NotificationType.PAYSLIP_ISSUED,
    ]);
    expect(unread(items)).toHaveLength(5);
  });

  it('never lie in the future or outlive the retention window', () => {
    for (const item of dataset.notifications) {
      expect(item.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
      expect(NOW.getTime() - item.createdAt.getTime()).toBeLessThan(
        85 * DAY_MS,
      );
      if (item.readAt) {
        expect(item.readAt.getTime()).toBeGreaterThanOrEqual(
          item.createdAt.getTime(),
        );
        expect(item.readAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
      }
    }
  });

  it('contain no secret', () => {
    expect(JSON.stringify(dataset.notifications)).not.toContain(PASSWORD_HASH);
  });
});
