import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { enter, expect, test, uniqueType } from './fixtures';

/** No accessibility violation, and nothing wider than the screen. */
async function audit(page: Page) {
  // Only once the page has its data, or the check would pass on a skeleton.
  await expect(page.locator('.animate-pulse')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(', ')}`,
    ),
    page.url(),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, `horizontal scroll on ${page.url()}`).toBe(0);
}

const PAGES = [
  ['/', 'Overview'],
  ['/endpoints', 'Endpoints'],
  ['/endpoints/new', 'New endpoint'],
  ['/events', 'Events'],
  ['/dlq', 'DLQ'],
  ['/playground', 'Playground'],
  ['/missing', 'Page not found'],
] as const;

test('has an accessible entrance', async ({ page }) => {
  await page.goto('/login');
  await expect(
    page.getByRole('button', { name: 'Enter live demo' }),
  ).toBeVisible();
  await audit(page);
});

for (const width of [360, 768, 1280]) {
  test(`has accessible pages that fit ${String(width)}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await enter(page);
    for (const [path, heading] of PAGES) {
      await page.goto(path);
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible();
      await audit(page);
    }
  });
}

test('has accessible dialogs, menus and detail pages', async ({
  page,
  api,
}) => {
  const eventType = uniqueType();
  const endpointId = await api.createEndpoint('always-fail', eventType);
  const eventId = await api.sendEvent(eventType);

  await page.goto(`/dlq?eventType=${eventType}`);
  await expect(
    page.getByRole('row').filter({ hasText: eventType }),
  ).toHaveCount(1);
  await audit(page);
  await page.getByRole('button', { name: 'Batch replay' }).click();
  await expect(page.getByRole('dialog')).toContainText('matching now');
  await audit(page);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Demo session' }).click();
  await audit(page);

  await page.goto(`/events/${eventId}`);
  await expect(page.getByRole('list', { name: 'Attempts' })).toBeVisible();
  await audit(page);

  await page.goto(`/endpoints/${endpointId}`);
  await page.getByRole('button', { name: 'Rotate secret' }).click();
  await audit(page);
  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('whsec_');
  await audit(page);
});
