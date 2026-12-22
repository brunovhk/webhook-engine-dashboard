import { enter, expect, kpi, test } from './fixtures';

test('shows the seeded data once the visitor has entered', async ({ page }) => {
  await enter(page);
  await expect(page.getByRole('banner')).toContainText(
    'Backend status: healthy',
  );

  // Totals grow with every run, but never below what the seed alone holds:
  // 11 deliveries and 4 dead letters. The tests replay their own.
  await expect
    .poll(() => kpi(page, 'Total deliveries'))
    .toBeGreaterThanOrEqual(11);
  await expect.poll(() => kpi(page, 'DLQ count')).toBeGreaterThanOrEqual(4);

  const chart = page.locator('section').filter({ hasText: 'Delivery status' });
  await expect(chart.locator('svg').first()).toBeVisible();
  const recent = page.locator('section').filter({ hasText: 'Recent events' });
  await expect(recent.getByRole('link').first()).toBeVisible();
});

test('keeps the session cookie out of reach of scripts', async ({
  page,
  context,
}) => {
  await enter(page);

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
  await enter(page);
  await page.goto('/dlq');
  await expect(
    page.getByRole('heading', { level: 1, name: 'DLQ' }),
  ).toBeVisible();
});
