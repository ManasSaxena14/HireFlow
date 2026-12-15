import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import { addJob, card, cardIn, column, dragCard, registerNewUser } from './helpers';

const databaseUrl =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hireflow@localhost:5433/hireflow_e2e';
const previewDir = fileURLToPath(new URL('../../../.mail-preview', import.meta.url));

test('candidate journey: add a job, move it to applied, see the reminder', async ({ page }) => {
  await registerNewUser(page);
  await expect(page.getByText('Your board is empty')).toBeVisible();

  await page.getByRole('button', { name: 'Add your first job' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a job' });
  await dialog.getByLabel('Job title').fill('Platform Engineer');
  await dialog.getByLabel('Company').fill('Northwind');
  await dialog.getByLabel('Location').fill('Bengaluru');
  await dialog.getByLabel('Tags').fill('remote, infra');
  await dialog.getByRole('button', { name: 'Add to board' }).click();
  await expect(dialog).toBeHidden();

  await expect(cardIn(page, 'saved', 'Platform Engineer')).toBeVisible();

  await dragCard(page, 'Platform Engineer', 'applied');
  await expect(cardIn(page, 'applied', 'Platform Engineer')).toBeVisible();
  await expect(page.getByTestId('stats').getByText('Applied this week')).toBeVisible();

  await card(page, 'Platform Engineer')
    .getByRole('button', { name: 'Platform Engineer', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Job details' });
  await expect(sheet.getByTestId('reminders')).toContainText(
    'Time to follow up on Platform Engineer at Northwind.',
  );
  await expect(sheet.getByTestId('timeline')).toContainText('Saved → Applied');

  await sheet.getByLabel('Add a note').fill('Spoke to the recruiter on Monday.');
  await sheet.getByRole('button', { name: 'Save note' }).click();
  await expect(sheet.getByText('Spoke to the recruiter on Monday.')).toBeVisible();

  await page.keyboard.press('Escape');
  await page.reload();
  await expect(cardIn(page, 'applied', 'Platform Engineer')).toBeVisible();
});

test('the board stays still while a card is dragged over its middle', async ({ page }) => {
  await registerNewUser(page);
  await addJob(page, 'Systems Engineer', 'Corvid');

  const board = page.locator('[data-board]');
  expect(await board.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await board.evaluate((el) => {
    el.addEventListener('scroll', () => el.setAttribute('data-moved', String(el.scrollLeft)));
  });

  // How fast the card moves decides whether the drag library uses an out-of-date size.
  for (const steps of [4, 15, 4, 15, 8, 15]) {
    const from = await card(page, 'Systems Engineer').boundingBox();
    const to = await column(page, 'interview').boundingBox();
    if (!from || !to) throw new Error('card or column is not on screen');
    await page.mouse.move(from.x + 90, from.y + 42);
    await page.mouse.down();
    await page.mouse.move(from.x + 110, from.y + 52, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps });
    await page.waitForTimeout(200);
    await expect(page.locator('.animate-lift')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await board.getAttribute('data-moved')).toBeNull();
  }
});

// The board still scrolls when the card is held at its edge.
test('holding a card at the edge of the board scrolls it', async ({ page }) => {
  await registerNewUser(page);
  await addJob(page, 'Network Engineer', 'Corvid');

  const board = page.locator('[data-board]');
  const from = await card(page, 'Network Engineer').boundingBox();
  const area = await board.boundingBox();
  if (!from || !area) throw new Error('card or board is not on screen');
  await page.mouse.move(from.x + 90, from.y + 42);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width - 20, area.y + 120, { steps: 15 });
  await expect
    .poll(() => board.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft))
    .toBeLessThanOrEqual(1);
  // Only the board moves, not the page around it.
  expect((await board.boundingBox())?.x).toBe(area.x);
  await page.mouse.move(area.x + 20, area.y + 120, { steps: 15 });
  await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBe(0);
  await page.keyboard.press('Escape');
  await page.mouse.up();
});

test('a card can be moved without dragging', async ({ page }) => {
  await registerNewUser(page);
  await addJob(page, 'Data Engineer', 'Tessera');

  await page.getByLabel('Move Data Engineer to').selectOption('interview');

  await expect(cardIn(page, 'interview', 'Data Engineer')).toBeVisible();
  await expect(cardIn(page, 'saved', 'Data Engineer')).toBeHidden();
});

test('adding a duplicate opens the existing card', async ({ page }) => {
  await registerNewUser(page);
  await addJob(page, 'Site Reliability Engineer', 'Meridian');

  await page.getByRole('button', { name: 'Add a job', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a job' });
  await dialog.getByLabel('Job title').fill('site reliability engineer');
  await dialog.getByLabel('Company').fill('MERIDIAN');
  await dialog.getByRole('button', { name: 'Add to board' }).click();

  await expect(page.getByText('Already on your board')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Job details' })).toContainText(
    'Site Reliability Engineer',
  );
  await expect(page.getByTestId('board-card')).toHaveCount(1);
});

test('searching and archiving', async ({ page }) => {
  await registerNewUser(page);
  await addJob(page, 'Backend Developer', 'Halcyon');
  await addJob(page, 'Product Designer', 'Quill');

  await page.getByLabel('Search by title or company').fill('quill');
  await expect(card(page, 'Backend Developer')).toBeHidden();
  await expect(card(page, 'Product Designer')).toBeVisible();
  await page.getByLabel('Search by title or company').fill('');

  await card(page, 'Backend Developer')
    .getByRole('button', { name: 'Backend Developer', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Job details' })
    .getByRole('button', { name: 'Archive' })
    .click();
  await expect(card(page, 'Backend Developer')).toBeHidden();

  await page.getByLabel('Show archived').check();
  await expect(card(page, 'Backend Developer')).toBeVisible();
});

test('a due reminder reaches the notification list and is emailed once', async ({ page }) => {
  const email = await registerNewUser(page);
  await addJob(page, 'Machine Operator', 'Lumen');
  await page.getByLabel('Move Machine Operator to').selectOption('applied');
  await expect(cardIn(page, 'applied', 'Machine Operator')).toBeVisible();

  const db = new pg.Client({ connectionString: databaseUrl });
  await db.connect();
  const { rowCount } = await db.query(
    `UPDATE reminders r SET remind_at = now() - interval '1 minute'
       FROM users u
      WHERE u.id = r.user_id AND u.email = $1`,
    [email],
  );
  await db.end();
  expect(rowCount).toBe(1);

  // The scan is scheduled once a minute, so allow for a full cycle.
  await page.goto('/app/notifications');
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('Time to follow up on Machine Operator at Lumen.')).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 100_000, intervals: [5_000] });

  await expect(page.getByRole('link', { name: /Notifications\s*1 unread/ })).toBeVisible();

  // One reminder email for this address, and no more. The sign-up code comes from Neon Auth,
  // not from the worker, so it is not in this count.
  const prefix = email.replace(/[^a-z0-9]+/gi, '-');
  await expect
    .poll(async () => (await readdir(previewDir)).filter((f) => f.includes(prefix)).length, {
      timeout: 20_000,
    })
    .toBe(1);
});
