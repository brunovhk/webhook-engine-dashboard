import { expect, receiverUrl, test, uniqueType } from './fixtures';

test('shows a seeded endpoint as read-only', async ({ page, api }) => {
  const seeded = await api.protectedEndpoint('ok');

  await page.goto(`/endpoints/${seeded.id}`);

  await expect(page.getByText('This is a seeded demo endpoint')).toBeVisible();
  for (const name of ['Edit', 'Rotate secret', 'Delete']) {
    await expect(page.getByRole('button', { name })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  }
});

test('creates an endpoint, shows its secret once and deletes it', async ({
  page,
}) => {
  const eventType = uniqueType();
  await page.goto('/endpoints/new');
  await page.getByRole('button', { name: 'ok', exact: true }).click();
  await expect(page.getByLabel('URL')).toHaveValue(receiverUrl('ok'));
  await page.getByLabel('Event types').fill(eventType);
  await page.getByRole('button', { name: 'Create endpoint' }).click();

  const dialog = page.getByRole('dialog', { name: 'Signing secret' });
  await expect(dialog).toContainText('whsec_');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'I have saved it' }).click();

  await expect(page.getByText(eventType)).toBeVisible();
  await page.reload();
  await expect(page.getByText(eventType)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('whsec_');

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete endpoint' }).click();
  await expect(page).toHaveURL(/\/endpoints$/);
});
