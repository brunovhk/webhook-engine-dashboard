import { enter, expect, kpi, receiverUrl, test, uniqueType } from './fixtures';

// The seeded dead letters are only read: replaying them would add data on
// every run.
test('lists the seeded dead letters', async ({ page }) => {
  await enter(page, '/dlq?eventType=payment.failed');

  const rows = page
    .getByRole('row')
    .filter({ hasText: receiverUrl('always-fail') });
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThanOrEqual(3);
});

test('replays a dead letter once its receiver works', async ({ page, api }) => {
  const eventType = uniqueType();
  const endpointId = await api.createEndpoint('always-fail', eventType);
  const eventId = await api.sendEvent(eventType);

  await page.goto(`/dlq?eventType=${eventType}`);
  const row = page.getByRole('row').filter({ hasText: eventType });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('HTTP 500');
  // Nothing else runs meanwhile, so the counter moves only by this replay.
  await page.goto('/');
  await expect.poll(() => kpi(page, 'DLQ count')).toBeGreaterThan(0);
  const deadLetters = await kpi(page, 'DLQ count');
  await page.goto(`/dlq?eventType=${eventType}`);

  await api.pointTo(endpointId, 'ok');
  await row.getByRole('button', { name: /^Replay/ }).click();

  await expect(page.getByText('Queued again: 1 delivery.')).toBeVisible();
  await expect(page.getByText('No dead letter matches.')).toBeVisible();

  await page.goto(`/events/${eventId}`);
  await expect(page.getByText('Delivered', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Attempts' }).getByRole('listitem'),
  ).toHaveCount(6);

  await page.goto('/');
  await expect.poll(() => kpi(page, 'DLQ count')).toBe(deadLetters - 1);
});

test('replays a filtered batch', async ({ page, api }) => {
  const eventType = uniqueType();
  const endpointId = await api.createEndpoint('always-fail', eventType);
  await api.sendEvent(eventType);
  await api.sendEvent(eventType);

  await page.goto(`/dlq?eventType=${eventType}`);
  const rows = page.getByRole('row').filter({ hasText: eventType });
  await expect(rows).toHaveCount(2);

  await api.pointTo(endpointId, 'ok');
  await page.getByRole('button', { name: 'Batch replay' }).click();
  const dialog = page.getByRole('dialog', { name: 'Replay dead letters' });
  await expect(dialog.getByLabel('Event type')).toHaveValue(eventType);
  await expect(dialog).toContainText('Dead letters matching now: 2.');
  await dialog.getByRole('button', { name: 'Replay matching' }).click();

  await expect(dialog).toContainText('Queued again: 2 deliveries.');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('No dead letter matches.')).toBeVisible();
});
