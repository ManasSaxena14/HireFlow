import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import { registerNewUser } from './helpers';

const connectionString =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hireflow@localhost:5433/hireflow_e2e';

/** A company that has posted one live job, added straight to the database to keep the test short. */
async function addPostedJob() {
  const suffix = randomUUID().slice(0, 8);
  const word = `zephyr${suffix}`;
  const title = `Backend Engineer ${word}`;
  const slug = `larkspur-${suffix}`;
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const { rows: users } = await client.query<{ id: string }>(
      `INSERT INTO users (email, full_name) VALUES ($1, 'Asha Rao') RETURNING id`,
      [`poster-${suffix}@example.com`],
    );
    const { rows: companies } = await client.query<{ id: string }>(
      `INSERT INTO companies (name, slug) VALUES ('Larkspur', $1) RETURNING id`,
      [slug],
    );
    await client.query(
      `INSERT INTO jobs (company_id, title, slug, description, location, remote, status,
                         created_by, published_at, matched_at)
       VALUES ($1, $2, 'backend-engineer', $3, 'Remote, India', true, 'open', $4, now(), now())`,
      [
        companies[0]?.id,
        title,
        `You will build ${word} services.\n\nThe last line of the description.${' More text.'.repeat(40)}`,
        users[0]?.id,
      ],
    );
  } finally {
    await client.end();
  }
  return { word, title, url: `http://localhost:3000/c/${slug}/jobs/backend-engineer` };
}

test('finds a job in the feed and saves it to the board', async ({ page }) => {
  const { word, title, url } = await addPostedJob();
  await registerNewUser(page);
  await page.getByRole('link', { name: 'Find jobs' }).first().click();
  await expect(page.getByRole('heading', { name: 'Find jobs' })).toBeVisible();

  await page.getByLabel('Search jobs').fill('nothing-will-match-this-search');
  await expect(page.getByRole('heading', { name: 'No jobs found' })).toBeVisible();

  await page.getByLabel('Search jobs').fill(word);
  await page.getByLabel('Location').fill('india');
  await page.getByLabel('Remote only').check();
  const job = page.getByTestId('feed-job').filter({ hasText: title });
  await expect(job).toBeVisible();
  await expect(job).toHaveCount(1);
  await expect(job.getByRole('link', { name: /Apply/ })).toHaveAttribute('href', url);

  await job.getByRole('button', { name: /Read more/ }).click();
  await expect(job.getByText('The last line of the description.')).toBeVisible();

  await job.getByRole('button', { name: 'Save to board' }).click();
  await expect(page.getByText('Saved to your job board')).toBeVisible();
  await job.getByRole('link', { name: 'On your board' }).click();
  await expect(page).toHaveURL(/\/app\/tracker\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});

test('sets up, changes, pauses and deletes a job alert', async ({ page }) => {
  await registerNewUser(page);
  await page.getByRole('link', { name: 'Job alerts' }).first().click();
  await expect(page.getByRole('heading', { name: 'No alerts yet' })).toBeVisible();
  // The account was confirmed with the email code, so there is no reminder to confirm it.
  await expect(page.getByText('Please confirm your email to get alerts.')).toBeHidden();

  await page.getByRole('button', { name: 'Set up your first alert' }).click();
  const dialog = page.getByRole('dialog', { name: 'New job alert' });
  await dialog.getByRole('button', { name: 'Save alert' }).click();
  await expect(dialog.getByText('Give this alert a name')).toBeVisible();
  await expect(dialog.getByText('Enter at least one keyword')).toBeVisible();

  await dialog.getByLabel('Alert name').fill('Backend jobs');
  await dialog.getByLabel('Keywords').fill('node, postgres');
  await dialog.getByLabel('Places').fill('London');
  await dialog.getByLabel('When should we email you?').selectOption('instant');
  await dialog.getByLabel('Only remote jobs').check();
  await dialog.getByRole('button', { name: 'Save alert' }).click();
  await expect(dialog).toBeHidden();

  const card = page.getByTestId('alert-card');
  await expect(card.getByRole('heading', { name: 'Backend jobs' })).toBeVisible();
  await expect(card.getByText('Emails right away · In London · Remote only')).toBeVisible();
  await expect(card.getByRole('listitem').filter({ hasText: 'postgres' })).toBeVisible();

  await card.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit job alert' });
  await expect(edit.getByLabel('Keywords')).toHaveValue('node, postgres');
  await edit.getByLabel('Alert name').fill('Node jobs');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect(card.getByRole('heading', { name: 'Node jobs' })).toBeVisible();

  await card.getByRole('button', { name: 'Pause' }).click();
  await expect(card.getByText('Paused')).toBeVisible();
  await card.getByRole('button', { name: 'Turn on' }).click();
  await expect(card.getByText('Paused')).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Node jobs' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete alert' }).click();
  await expect(page.getByRole('heading', { name: 'No alerts yet' })).toBeVisible();
});
