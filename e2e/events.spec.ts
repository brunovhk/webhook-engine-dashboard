import { expect, test, uniqueType } from './fixtures';

test('follows an event from the playground to its attempts', async ({
  page,
  api,
}) => {
  const eventType = uniqueType();
  await api.createEndpoint('ok', eventType);
  await api.createEndpoint('flaky', eventType);

  await page.goto('/playground');
  await page.getByLabel('Event type').fill(eventType);
  await page.getByRole('button', { name: 'Send event' }).click();
  await expect(page.getByText('202 Accepted')).toBeVisible();
  await expect(page.getByText('Deliveries: 2')).toBeVisible();

  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await page.getByRole('link', { name: eventType }).click();

  // The flaky receiver accepts on its third attempt.
  const attempts = page
    .getByRole('list', { name: 'Attempts' })
    .getByRole('listitem');
  await expect(attempts).toHaveCount(4);
  await expect(attempts.filter({ hasText: 'HTTP 500' })).toHaveCount(2);
  await expect(attempts.filter({ hasText: 'HTTP 200' })).toHaveCount(2);
  const deliveries = page
    .getByRole('list', { name: 'Deliveries' })
    .getByRole('listitem');
  await expect(deliveries.filter({ hasText: 'Success' })).toHaveCount(2);
  await expect(page.getByText('Delivered', { exact: true })).toBeVisible();
});
