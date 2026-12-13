import { randomUUID } from 'node:crypto';
import type { MailMessage } from '@hireflow/shared';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { matchNewJobs } from '../src/alerts/match.js';
import { sendAlerts } from '../src/alerts/send.js';
import { renderMail } from '../src/mail/templates.js';
import type { EnqueueMail } from '../src/reminders/scan.js';

const pool = new pg.Pool({
  connectionString:
    process.env.TEST_DATABASE_URL ?? 'postgresql://hireflow@localhost:5433/hireflow_test',
});
const APP_URL = 'http://localhost:3000';
const COMPANY_PREFIX = 'alerts-test-';

const count = async (table: string, where = 'true') => {
  const { rows } = await pool.query<{ count: string }>(
    `SELECT count(*) FROM ${table} WHERE ${where}`,
  );
  return Number(rows[0]?.count);
};

async function addCompany(careersEnabled = true) {
  const slug = `${COMPANY_PREFIX}${randomUUID().slice(0, 8)}`;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO companies (name, slug, careers_enabled) VALUES ('Larkspur', $1, $2) RETURNING id`,
    [slug, careersEnabled],
  );
  return { id: (rows[0] as { id: string }).id, slug };
}

/**
 * Two jobs a company has just made live: one for backend alerts and one for design alerts.
 * They are not matched yet, as after the API publishes them.
 */
async function postJobs(options: { status?: string; careersEnabled?: boolean } = {}) {
  const company = await addCompany(options.careersEnabled);
  const poster = await addUser();
  const jobs = [
    ['Senior Backend Engineer', 'senior-backend', 'Build Node services.', 'Remote, India'],
    ['Product Designer', 'product-designer', 'Design the product.', 'London'],
  ];
  for (const [title, slug, description, location] of jobs) {
    await pool.query(
      `INSERT INTO jobs (company_id, title, slug, description, location, status, created_by,
                         published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
      [company.id, title, slug, description, location, options.status ?? 'open', poster],
    );
  }
  return company;
}

async function addUser(timezone = 'UTC', verified = true) {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (email, full_name, timezone, email_verified_at)
     VALUES ($1, 'Riya Menon', $2, $3) RETURNING id`,
    [`feed-${randomUUID()}@example.com`, timezone, verified ? new Date() : null],
  );
  return (rows[0] as { id: string }).id;
}

async function addAlert(
  userId: string,
  options: {
    keywords?: string[];
    frequency?: 'instant' | 'daily';
    name?: string;
    active?: boolean;
  } = {},
) {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO job_alerts (user_id, name, keywords, frequency, active)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [
      userId,
      options.name ?? 'Backend jobs',
      options.keywords ?? ['backend'],
      options.frequency ?? 'instant',
      options.active ?? true,
    ],
  );
  return (rows[0] as { id: string }).id;
}

describe('job alerts for posted jobs', () => {
  let queued: MailMessage[];
  const collect: EnqueueMail = async (message) => {
    queued.push(message);
  };

  beforeEach(async () => {
    queued = [];
    await pool.query(`DELETE FROM companies WHERE slug LIKE '${COMPANY_PREFIX}%'`);
    await pool.query('DELETE FROM job_alerts');
    await pool.query(`DELETE FROM notifications WHERE type = 'job-alert'`);
  });
  afterAll(async () => {
    await pool.end();
  });

  describe('alerts', () => {
    it('delivers a job at most once, however often the jobs run', async () => {
      const user = await addUser();
      const alert = await addAlert(user);
      const company = await postJobs();

      expect(await matchNewJobs(pool)).toEqual({ jobs: 2, matches: 1 });
      expect(await sendAlerts(pool, collect, APP_URL, 'instant')).toBe(1);
      const mail = queued[0] as Extract<MailMessage, { template: 'job-alert' }>;
      // The email links to the job on the company's careers page.
      expect(mail.groups[0]?.jobs[0]).toEqual({
        title: 'Senior Backend Engineer',
        companyName: 'Larkspur',
        location: 'Remote, India',
        url: `${APP_URL}/c/${company.slug}/jobs/senior-backend`,
      });

      expect(await matchNewJobs(pool)).toEqual({ jobs: 0, matches: 0 });
      expect(await sendAlerts(pool, collect, APP_URL, 'instant')).toBe(0);

      expect(queued).toHaveLength(1);
      expect(await count('alert_deliveries', `alert_id = '${alert}'`)).toBe(1);
      expect(await count('alert_deliveries', 'delivered_at IS NULL')).toBe(0);
      expect(await count('notifications', `user_id = '${user}' AND type = 'job-alert'`)).toBe(1);
    });

    it('does not match a job again if it comes back to be matched', async () => {
      await addAlert(await addUser());
      const company = await postJobs();
      await matchNewJobs(pool);
      await pool.query('UPDATE jobs SET matched_at = NULL WHERE company_id = $1', [company.id]);
      await matchNewJobs(pool);
      expect(await count('alert_deliveries')).toBe(1);
    });

    it('skips drafts and closed jobs, and marks jobs on a hidden careers page unsent', async () => {
      const alert = await addAlert(await addUser());
      await postJobs({ status: 'draft' });
      await postJobs({ status: 'closed' });
      const hidden = await postJobs({ careersEnabled: false });
      expect(await matchNewJobs(pool)).toEqual({ jobs: 2, matches: 0 });
      expect(await count('alert_deliveries', `alert_id = '${alert}'`)).toBe(0);
      expect(await count('jobs', `company_id = '${hidden.id}' AND matched_at IS NULL`)).toBe(0);
    });

    it('undoes the delivered marks if the email cannot be added', async () => {
      await addAlert(await addUser());
      await postJobs();
      await matchNewJobs(pool);
      const failing: EnqueueMail = async () => {
        throw new Error('queue is down');
      };
      await expect(sendAlerts(pool, failing, APP_URL, 'instant')).rejects.toThrow();
      expect(await count('alert_deliveries', 'delivered_at IS NULL')).toBe(1);
      expect(await sendAlerts(pool, collect, APP_URL, 'instant')).toBe(1);
    });

    it('ignores paused alerts and emails nobody without a confirmed address', async () => {
      await addAlert(await addUser(), { active: false });
      const unconfirmed = await addAlert(await addUser('UTC', false));
      await postJobs();
      await matchNewJobs(pool);
      expect(await sendAlerts(pool, collect, APP_URL, 'instant')).toBe(0);
      expect(queued).toEqual([]);
      expect(await count('alert_deliveries')).toBe(1);
      expect(await count('alert_deliveries', `alert_id = '${unconfirmed}'`)).toBe(1);
    });

    it('groups jobs by alert and lists a job only once in the email', async () => {
      const user = await addUser();
      await addAlert(user, { name: 'Backend', keywords: ['backend'] });
      await addAlert(user, { name: 'Node', keywords: ['node'] });
      await addAlert(user, { name: 'Design', keywords: ['designer'] });
      await postJobs();
      await matchNewJobs(pool);
      await sendAlerts(pool, collect, APP_URL, 'instant');

      expect(queued).toHaveLength(1);
      const mail = queued[0] as Extract<MailMessage, { template: 'job-alert' }>;
      expect(mail.link).toBe(`${APP_URL}/app/feed`);
      expect(mail.groups.map((group) => group.alertName).sort()).toEqual(['Backend', 'Design']);
      expect(await count('alert_deliveries', 'delivered_at IS NOT NULL')).toBe(3);
    });

    it('keeps the email short when many jobs wait', async () => {
      const user = await addUser();
      const alert = await addAlert(user);
      const company = await addCompany();
      for (let index = 0; index < 25; index++) {
        const { rows } = await pool.query<{ id: string }>(
          `INSERT INTO jobs (company_id, title, slug, description, status, created_by, matched_at)
           VALUES ($1, $2, $3, 'About the job', 'open', $4, now()) RETURNING id`,
          [company.id, `Backend ${index}`, `backend-${index}`, user],
        );
        await pool.query(`INSERT INTO alert_deliveries (alert_id, job_id) VALUES ($1, $2)`, [
          alert,
          rows[0]?.id,
        ]);
      }
      await sendAlerts(pool, collect, APP_URL, 'instant');
      const mail = queued[0] as Extract<MailMessage, { template: 'job-alert' }>;
      expect(mail.groups[0]?.jobs).toHaveLength(20);
      expect(mail.moreCount).toBe(5);
      expect(await count('alert_deliveries', 'delivered_at IS NULL')).toBe(0);
    });

    describe('daily email', () => {
      // 08:15 in Kolkata is 02:45 in UTC.
      const morning = new Date('2026-11-10T02:45:00Z');
      const afternoon = new Date('2026-11-10T09:00:00Z');
      const nextMorning = new Date('2026-11-11T02:45:00Z');

      const prepare = async (timezone: string) => {
        await addAlert(await addUser(timezone), { frequency: 'daily' });
        await postJobs();
        await matchNewJobs(pool);
      };

      it('goes at 8 am on the person’s own clock, and not before', async () => {
        await prepare('Asia/Kolkata');
        expect(await sendAlerts(pool, collect, APP_URL, 'daily', afternoon)).toBe(0);
        expect(await sendAlerts(pool, collect, APP_URL, 'instant', morning)).toBe(0);
        expect(await sendAlerts(pool, collect, APP_URL, 'daily', morning)).toBe(1);
        expect(queued[0]).toMatchObject({ template: 'job-alert', kind: 'daily' });
      });

      it('is sent once a day', async () => {
        await prepare('Asia/Kolkata');
        await sendAlerts(pool, collect, APP_URL, 'daily', morning);

        await pool.query(
          `UPDATE jobs SET title = 'Backend Lead', matched_at = NULL
                           WHERE title = 'Product Designer'
                             AND company_id IN (SELECT id FROM companies WHERE slug LIKE $1)`,
          [`${COMPANY_PREFIX}%`],
        );
        await matchNewJobs(pool);
        const laterToday = new Date(morning.getTime() + 15 * 60_000);
        expect(await sendAlerts(pool, collect, APP_URL, 'daily', laterToday)).toBe(0);
        expect(await sendAlerts(pool, collect, APP_URL, 'daily', nextMorning)).toBe(1);
        expect(queued).toHaveLength(2);
      });

      it('uses a time zone that is not on the hour', async () => {
        await prepare('Asia/Kathmandu');
        // 08:00 in Kathmandu, which is 5 hours and 45 minutes ahead of UTC.
        expect(
          await sendAlerts(pool, collect, APP_URL, 'daily', new Date('2026-11-10T02:15:00Z')),
        ).toBe(1);
      });
    });
  });

  describe('job alert email', () => {
    const message: Extract<MailMessage, { template: 'job-alert' }> = {
      template: 'job-alert',
      kind: 'daily',
      to: 'riya@example.com',
      dedupeKey: 'x',
      name: 'Riya',
      groups: [
        {
          alertName: 'Backend <jobs>',
          jobs: [
            {
              title: 'Engineer <b>',
              companyName: 'Larkspur',
              location: 'London',
              url: 'https://example.com/1?a=1&b=2',
            },
          ],
        },
      ],
      moreCount: 2,
      link: 'http://localhost:3000/app/feed',
    };

    it('escapes what came from outside and lists the links', () => {
      const mail = renderMail(message);
      expect(mail.subject).toBe('Your daily jobs: 3 new jobs');
      expect(mail.html).toContain('Engineer &lt;b&gt;');
      expect(mail.html).toContain('Backend &lt;jobs&gt;');
      expect(mail.html).not.toContain('<b>');
      expect(mail.html).toContain('https://example.com/1?a=1&amp;b=2');
      expect(mail.text).toContain(
        '- Engineer <b> (Larkspur, London): https://example.com/1?a=1&b=2',
      );
      expect(mail.text).toContain('And 2 more on HireFlow.');
    });

    it('uses the right words for one job', () => {
      const mail = renderMail({ ...message, kind: 'instant', moreCount: 0 });
      expect(mail.subject).toBe('1 new job for your alerts');
      expect(mail.text).toContain('We found 1 new job that matches your alerts.');
    });
  });
});
