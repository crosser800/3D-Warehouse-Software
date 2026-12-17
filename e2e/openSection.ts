import type { Page } from '@playwright/test';

export async function openSection(page: Page, name: string) {
  await page.goto('/');
  await page.locator('.app-shell').waitFor();
  const trigger = page.getByRole('button', { name: 'Open navigation', exact: true });
  const more = page.getByRole('button', { name: 'More', exact: true });
  if (await trigger.isVisible()) await trigger.click();
  else if (await more.isVisible()) await more.click();
  await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
}
