import { expect, test } from '@playwright/test';

test('the toggle switches the interface to English and keeps it across a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByRole('group', { name: 'Langue' }).getByRole('button', { name: 'English' }).click();

  const tabs = page.getByRole('navigation', { name: 'Sections' });
  await expect(tabs.getByRole('link', { name: 'The desk' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('DRAWER 01 · TEST')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(tabs.getByRole('link', { name: 'The desk' })).toBeVisible();
  await expect(page.getByText('12 ORPHANS')).toBeVisible();
  await expect(page).toHaveTitle('Kasten');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'The drawer your vault lives in.');

  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Français' }).click();
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le bureau' }),
  ).toBeVisible();
});

test.describe('a browser that prefers English', () => {
  test.use({ locale: 'en-US' });

  test('gets English without touching the toggle', async ({ page }) => {
    await page.goto('/registers');
    await expect(page.getByRole('heading', { name: 'The registers', level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});
