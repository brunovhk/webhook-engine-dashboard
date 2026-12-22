import { expect, test } from './fixtures';

test('starts a demo session by itself and shows the seeded data', async ({
  page,
}) => {
  const session = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/auth/demo-session') &&
      response.request().method() === 'POST',
  );
  await page.goto('/');
  expect((await session).status()).toBe(201);

  await expect(page.getByText('Demo session active.')).toBeVisible();
  await expect(page.getByRole('banner')).toContainText(
    'Backend status: healthy',
  );

  // Totals grow with every run, so only that there is something.
  const total = page
    .locator('dl > div')
    .filter({ hasText: 'Total deliveries' })
    .locator('dd span')
    .first();
  await expect(total).toHaveText(/^[1-9][\d,.]*$/);

  const chart = page.locator('section').filter({ hasText: 'Delivery status' });
  await expect(chart.locator('svg').first()).toBeVisible();
  const recent = page.locator('section').filter({ hasText: 'Recent events' });
  await expect(recent.getByRole('link').first()).toBeVisible();
});

test('keeps the session cookie out of reach of scripts', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByText('Demo session active.')).toBeVisible();

  const cookie = (await context.cookies()).find(
    ({ name }) => name === 'demo_session',
  );
  expect(cookie).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
  });
  expect(await page.evaluate(() => document.cookie)).toBe('');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('serves client routes on a full load', async ({ page }) => {
  await page.goto('/dlq');
  await expect(
    page.getByRole('heading', { level: 1, name: 'DLQ' }),
  ).toBeVisible();
});
