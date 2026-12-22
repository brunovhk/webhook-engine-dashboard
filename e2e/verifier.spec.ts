import { enter, expect, test } from './fixtures';

test('verifies a signature in the browser', async ({ page }) => {
  await enter(page, '/playground');
  await page.getByRole('button', { name: 'Fill with a sample' }).click();
  await expect(page.getByLabel('X-Webhook-Signature')).toHaveValue(
    /^t=\d+,v1=/,
  );
  await page.getByRole('button', { name: 'Verify signature' }).click();
  await expect(page.getByText('Signature matches.')).toBeVisible();

  await page.getByLabel('Raw body').fill('{"tampered":true}');
  await page.getByRole('button', { name: 'Verify signature' }).click();
  await expect(page.getByText('Signature does not match')).toBeVisible();
});
