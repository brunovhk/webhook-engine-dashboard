import { enter, expect, test } from './fixtures';

const signOut = async (page: import('@playwright/test').Page) => {
  await page.getByRole('button', { name: 'Demo session' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
};

test('asks to enter and returns to the address asked for', async ({ page }) => {
  await page.goto('/dlq?eventType=payment.failed');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByRole('button', { name: 'Enter live demo' }).click();

  await expect(page).toHaveURL(/\/dlq\?eventType=payment\.failed$/);
});

test('leaves in every tab on sign out', async ({ page, context }) => {
  await enter(page);
  const other = await context.newPage();
  await other.goto('/endpoints');
  await expect(
    other.getByRole('heading', { level: 1, name: 'Endpoints' }),
  ).toBeVisible();

  await signOut(page);

  for (const tab of [page, other]) {
    await expect(tab).toHaveURL(/\/login$/);
    await expect(tab.getByText('You signed out.')).toBeVisible();
  }
  // The session is over for the backend too, not only on screen.
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Enter live demo' }),
  ).toBeVisible();
  expect(await context.cookies()).toEqual([]);
});

test('renews an expired session, but asks again after a reload', async ({
  page,
  context,
}) => {
  await enter(page);
  await context.clearCookies();

  const renewal = page.waitForResponse((response) =>
    response.url().endsWith('/api/auth/demo-session'),
  );
  // The request that was refused, answered when replayed.
  const replay = page.waitForResponse(
    (response) =>
      response.url().includes('/api/metrics/summary') &&
      response.status() === 200,
  );
  await page.getByRole('button', { name: 'Refresh' }).click();
  expect((await renewal).status()).toBe(201);
  await replay;
  await expect(page).toHaveURL(/\/$/);

  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});
