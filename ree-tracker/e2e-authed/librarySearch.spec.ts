import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

// The Library's search, typed a key at a time: the address follows the box, and once
// drove it, which dropped letters. Reads only, so any order.
test('the Library’s search keeps what’s typed, opens what it finds, and Back returns to it', async ({ page }) => {
  await signIn(page);
  await page.goto('/library');
  const box = page.getByRole('searchbox', { name: 'Search the Library' });
  await box.pressSequentially('power factor', { delay: 25 });
  await expect(box).toHaveValue('power factor');
  const tools = page.getByRole('region', { name: 'Units and tools' });
  await expect(tools.getByRole('link').first()).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/q=power\+factor/);
  // A letter in the middle stays in the middle.
  await box.press('Home');
  await box.pressSequentially('re', { delay: 25 });
  await expect(box).toHaveValue('repower factor');
  await box.fill('power factor');
  await expect(page).toHaveURL(/q=power\+factor$/);
  await tools.getByRole('link').first().click();
  await expect(page).toHaveURL(/tab=conversion/);
  await page.goBack();
  await expect(box).toHaveValue('power factor');
});
