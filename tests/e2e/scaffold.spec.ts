import { test, expect } from '@playwright/test';

test('switches language, persists it and opens a display route', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cuelia' })).toBeVisible();
  await page.getByLabel('Lingua', { exact: true }).selectOption('en');
  await expect(page.getByText('Presentation control', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Language', { exact: true })).toHaveValue('en');
  await page.goto('/display/stage');
  await expect(page.getByText('Waiting for content', { exact: true })).toBeVisible();
});

test('bootstraps first admin, creates operator, isolates a second admin and links via co-sign', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#bootstrap-workspace').fill('Spazio A');
  await page.getByLabel('Nome', { exact: true }).fill('Admin A');
  await page.getByLabel('Email', { exact: true }).fill('admin-a@cuelia.local');
  await page.getByLabel('Password', { exact: true }).fill('password1234');
  await page.getByLabel('Conferma password', { exact: true }).fill('password1234');
  await page.getByRole('button', { name: 'Crea amministratore e accedi' }).click();

  await expect(page.getByRole('heading', { name: 'Utenti e ruoli' })).toBeVisible();

  await page.locator('#new-user-name').fill('Operatore A');
  await page.locator('#new-user-email').fill('op-a@cuelia.local');
  await page.locator('#new-user-password').fill('password5678');
  await page.locator('#new-user-role').selectOption('operator');
  await page.getByRole('button', { name: 'Crea utente' }).click();
  await expect(page.getByText('op-a@cuelia.local')).toBeVisible();

  // Sign out and register a second independent administrator from the initial screen.
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByRole('heading', { name: 'Accedi alla regia' })).toBeVisible();

  await page.getByRole('tab', { name: 'Nuovo amministratore' }).click();
  await page.locator('#register-admin-workspace').fill('Spazio B');
  await page.locator('#register-admin-name').fill('Admin B');
  await page.locator('#register-admin-email').fill('admin-b@cuelia.local');
  await page.locator('#register-admin-password').fill('password9999');
  await page.locator('#register-admin-confirm').fill('password9999');
  await page.getByRole('button', { name: 'Crea nuovo amministratore' }).click();

  // Admin B is strictly isolated: cannot see Operatore A.
  await expect(page.getByText('admin-b@cuelia.local')).toBeVisible();
  await expect(page.getByText('op-a@cuelia.local')).toHaveCount(0);

  // Dual-credential co-sign with Admin B + Admin A unlocks shared workspaces.
  await page.locator('#share-group-name').fill('Regia Condivisa');
  await page.locator('#share-own-password').fill('password9999');
  await page.locator('#cosigner-email-0').fill('admin-a@cuelia.local');
  await page.locator('#cosigner-password-0').fill('password1234');
  await page.getByRole('button', { name: 'Verifica credenziali e attiva condivisione' }).click();

  await expect(page.locator('#active-workspace-select')).toBeVisible();
  await page.locator('#active-workspace-select').selectOption({ label: 'Spazio A (Condiviso)' });
  await expect(page.getByText('op-a@cuelia.local')).toBeVisible();

  // Sign out and verify Operator A cannot access admin panels.
  await page.getByRole('button', { name: 'Esci' }).click();
  await page.locator('#signin-email').fill('op-a@cuelia.local');
  await page.locator('#signin-password').fill('password5678');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByText('Operatore A')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Utenti e ruoli' })).toHaveCount(0);
});
