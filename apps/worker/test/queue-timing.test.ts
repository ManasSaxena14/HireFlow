import {
  ALERTS_DIGEST_QUEUE,
  ALERTS_MATCH_QUEUE,
  CLEANUP_QUEUE,
  isJobAddedMessage,
  MAIL_QUEUE,
  REMINDERS_SCAN_QUEUE,
  RESUME_PARSE_QUEUE,
} from '@hireflow/shared';
import { PgBoss } from 'pg-boss';
import { describe, expect, it } from 'vitest';
import { pollSeconds, QUEUE_TIMERS, reminderSchedule } from '../src/queue-timing.js';

const QUEUES = [
  MAIL_QUEUE,
  RESUME_PARSE_QUEUE,
  ALERTS_MATCH_QUEUE,
  REMINDERS_SCAN_QUEUE,
  ALERTS_DIGEST_QUEUE,
  CLEANUP_QUEUE,
];

describe('queue timing', () => {
  it('looks at every queue at most once a minute in production, and quickly elsewhere', () => {
    for (const queue of QUEUES) {
      expect(pollSeconds(queue, true)).toBeGreaterThanOrEqual(60);
      expect(pollSeconds(queue, false)).toBe(2);
    }
    expect(() => pollSeconds('unknown', true)).toThrow(/unknown/);
  });

  it('looks for due reminders less often in production', () => {
    expect(reminderSchedule(true)).toBe('*/5 * * * *');
    expect(reminderSchedule(false)).toBe('* * * * *');
  });

  it('uses settings the job queue accepts', () => {
    expect(
      () => new PgBoss({ connectionString: 'postgres://localhost/x', ...QUEUE_TIMERS }),
    ).not.toThrow();
  });

  it('knows a job-added message from anything else', () => {
    expect(isJobAddedMessage({ type: 'job-added', queue: MAIL_QUEUE })).toBe(true);
    expect(isJobAddedMessage('ready')).toBe(false);
    expect(isJobAddedMessage(null)).toBe(false);
    expect(isJobAddedMessage({ type: 'job-added' })).toBe(false);
  });
});
