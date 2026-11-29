import { expect, test } from '@playwright/test';

test('shows the sign-in screen when signed out', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'EdgeBro' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('clicking sign in starts the OAuth redirect', async ({ page }) => {
  await page.route('**/auth/v1/authorize**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html>stub</html>' }),
  );

  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page).toHaveURL(/\/auth\/v1\/authorize/);
});
