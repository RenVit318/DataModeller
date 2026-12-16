import { expect, test } from '@playwright/test';

// PSA N1 and B1: the app makes no network requests outside its own origin.
test('de lege app start zonder fouten en zonder verzoeken buiten de app', async ({ page, baseURL }) => {
  const extern: string[] = [];
  const fouten: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL ?? '')) extern.push(r.url());
  });
  page.on('pageerror', (e) => fouten.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') fouten.push(m.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'DataModeller' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  expect(extern).toEqual([]);
  expect(fouten).toEqual([]);
});
