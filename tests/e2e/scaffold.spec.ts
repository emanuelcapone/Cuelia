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

test('bootstraps admin, manages songs, schedules & live multi-display sync (RF-01..05, RF-10), supports username-only users and isolated multi-admin co-sign', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#bootstrap-workspace').fill('Spazio A');
  await page.locator('#bootstrap-name').fill('Admin A');
  await page.locator('#bootstrap-email').fill('admin-a@cuelia.local');
  await page.locator('#bootstrap-password').fill('password1234');
  await page.locator('#bootstrap-confirm').fill('password1234');
  await page.getByRole('button', { name: 'Crea amministratore e accedi' }).click();

  // Default tab is Regia live (Quelea-style control room): verify Preview & Live panels, then open Libreria canti.
  await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible();
  await page.getByRole('tab', { name: 'Libreria canti' }).click();
  await expect(page.getByRole('heading', { name: 'Libreria canti' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo canto' }).first().click();
  await page.locator('#song-title').fill('La Tua Bontà');
  await page.locator('#song-author').fill('Chiesa Siloe');
  await page.locator('#song-tags').fill('Lode, Adorazione');
  await page.getByLabel('Testo Strofa 1', { exact: true }).fill('Grande è la Tua fedeltà');
  await page.getByRole('button', { name: 'Salva canto' }).click();
  await expect(page.getByText('Canto salvato correttamente.', { exact: true })).toBeVisible();

  await page.getByPlaceholder('Cerca per titolo, testo, autore o tag…').fill('fedelta');
  await expect(page.getByRole('button', { name: /La Tua Bontà/ }).first()).toBeVisible();

  // RF-02 & RF-03: Create a schedule, add song, insert manual --- slide break in schedule-local copy.
  await page.getByRole('tab', { name: 'Scalette e slide' }).click();
  await expect(page.getByRole('heading', { name: 'Scalette' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuova scaletta' }).first().click();
  await page.locator('#schedule-title').fill('Culto Domenicale');
  await page.getByRole('button', { name: '+ Aggiungi canto' }).click();
  await page.getByRole('button', { name: /La Tua Bontà/ }).click();

  await page
    .getByLabel('Strofa 1 Testo', { exact: true })
    .fill('Grande è la Tua fedeltà\n---\nOgni mattina nuova è');
  await expect(page.getByText('2 slide', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Salva scaletta' }).click();
  await expect(page.getByText('Scaletta salvata correttamente.', { exact: true })).toBeVisible();

  // RF-04, RF-05 & RF-10: Switch to Regia live, connect Main & Stage displays and project live.
  await page.getByRole('tab', { name: 'Regia live' }).click();
  await expect(
    page.getByRole('region', { name: 'Preview' }).getByRole('heading', { name: 'La Tua Bontà' }),
  ).toBeVisible();

  const mainHref = await page
    .getByRole('link', { name: 'Apri Display principale' })
    .getAttribute('href');
  const stageHref = await page
    .getByRole('link', { name: 'Apri Monitor palco' })
    .getAttribute('href');
  expect(mainHref).toBeTruthy();
  expect(stageHref).toBeTruthy();

  const mainDisplayPage = await context.newPage();
  const stageDisplayPage = await context.newPage();
  await mainDisplayPage.goto(mainHref!);
  await stageDisplayPage.goto(stageHref!);

  await expect(page.getByText('(2)', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Invia Live' }).click();
  await expect(mainDisplayPage.getByText('Grande è la Tua fedeltà', { exact: true })).toBeVisible();
  await expect(stageDisplayPage.getByText('Grande è la Tua fedeltà', { exact: true })).toBeVisible();
  await expect(stageDisplayPage.getByText('Prossima slide', { exact: true })).toBeVisible();
  await expect(stageDisplayPage.getByText('Ogni mattina nuova è', { exact: true })).toBeVisible();

  // Toggle Black mode and verify Main display turns black immediately.
  await page.getByRole('button', { name: 'Nero', exact: true }).click();
  await expect(mainDisplayPage.locator('main[data-profile="main"][data-mode="black"]')).toBeVisible();

  // RF-07: Open Bibbia offline tab, import a translation, look up Giovanni 3:16-18 and send Live.
  await page.getByRole('tab', { name: 'Bibbia', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bibbia offline' })).toBeVisible();
  await page.getByRole('button', { name: 'Importa Bibbia (JSON/XML)', exact: true }).click();
  await page.locator('#bible-import-code').fill('RIV');
  await page.locator('#bible-import-name').fill('Riveduta 1927');
  await page.locator('#bible-import-content').fill(
    JSON.stringify({
      code: 'RIV',
      name: 'Riveduta 1927',
      language: 'it',
      books: [
        {
          id: 'JHN',
          name: 'Giovanni',
          aliases: ['gv'],
          chapters: {
            '3': {
              '16': 'Poiché Iddio ha tanto amato il mondo.',
              '17': 'Iddio non ha mandato il Figliuolo per giudicare.',
              '18': 'Chi crede in lui non è giudicato.',
            },
          },
        },
      ],
    }),
  );
  await page.getByRole('button', { name: 'Importa traduzione', exact: true }).click();
  await expect(page.getByText('Traduzione importata correttamente.', { exact: true })).toBeVisible();
  await page
    .getByPlaceholder('Vai al passo (es. Giovanni 3:16-18 o Salmi 23)…')
    .fill('Giovanni 3:16-18');
  await page.getByRole('button', { name: 'Apri passo', exact: true }).click();
  await expect(page.getByText(/Iddio ha tanto amato il mondo/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Invia Live', exact: true }).click();
  await expect(page.getByText('Passo biblico inviato al Live.', { exact: true })).toBeVisible();
  await expect(mainDisplayPage.getByText(/Iddio ha tanto amato il mondo/)).toBeVisible();

  // RF-06: Open Temi tab, create a custom theme and verify it is saved.
  await page.getByRole('tab', { name: 'Temi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Temi grafici' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo tema', exact: true }).first().click();
  await page.locator('#theme-name').fill('Oro Domenicale');
  await page.getByRole('button', { name: 'Salva tema', exact: true }).click();
  await expect(page.getByText('Tema salvato correttamente.', { exact: true })).toBeVisible();

  // RF-08: Open Media tab and confirm media library renders cleanly.
  await page.getByRole('tab', { name: 'Media', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Libreria media' })).toBeVisible();

  // RF-09: Switch to Telecomando tab, verify touch-lock toggle and dedicated /remote route.
  await page.getByRole('tab', { name: 'Telecomando', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Telecomando regia', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Blocca tocco', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sblocca comandi', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sblocca comandi', exact: true }).click();

  const remotePage = await context.newPage();
  await remotePage.goto('/remote');
  await expect(
    remotePage.getByRole('heading', { name: 'Telecomando regia', exact: true }),
  ).toBeVisible();
  await remotePage.close();

  await mainDisplayPage.close();
  await stageDisplayPage.close();

  // Switch to Spazio e sicurezza tab, verify Backup panel and create a username-only operator (no email).
  await page.getByRole('tab', { name: 'Spazio e sicurezza' }).click();
  await expect(page.getByRole('heading', { name: 'Backup e ripristino spazio', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Utenti e ruoli' })).toBeVisible();

  await page.locator('#new-user-name').fill('Operatore A');
  await page.locator('#new-user-username').fill('op.regia');
  await page.locator('#new-user-password').fill('password5678');
  await page.locator('#new-user-role').selectOption('operator');
  await page.getByRole('button', { name: 'Crea utente' }).click();
  await expect(page.getByText('@op.regia', { exact: true })).toBeVisible();

  // Sign out and register a second independent administrator from the initial screen (username-only).
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByRole('heading', { name: 'Accedi alla regia' })).toBeVisible();

  await page.getByRole('tab', { name: 'Nuovo amministratore' }).click();
  await page.locator('#register-admin-workspace').fill('Spazio B');
  await page.locator('#register-admin-name').fill('Admin B');
  await page.locator('#register-admin-username').fill('admin.b');
  await page.locator('#register-admin-password').fill('password9999');
  await page.locator('#register-admin-confirm').fill('password9999');
  await page.getByRole('button', { name: 'Crea nuovo amministratore' }).click();

  // Admin B is strictly isolated: cannot see Spazio A's song or Operatore A.
  await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible();
  await page.getByRole('tab', { name: 'Libreria canti' }).click();
  await expect(page.getByRole('heading', { name: 'Libreria canti' })).toBeVisible();
  await expect(page.getByText('La Tua Bontà')).toHaveCount(0);

  await page.getByRole('tab', { name: 'Spazio e sicurezza' }).click();
  await expect(page.getByText('@admin.b', { exact: true })).toBeVisible();
  await expect(page.getByText('@op.regia', { exact: true })).toHaveCount(0);

  // Dual-credential co-sign with Admin B + Admin A unlocks shared workspaces.
  await page.locator('#share-group-name').fill('Regia Condivisa');
  await page.locator('#share-own-password').fill('password9999');
  await page.locator('#cosigner-email-0').fill('admin-a@cuelia.local');
  await page.locator('#cosigner-password-0').fill('password1234');
  await page.getByRole('button', { name: 'Verifica credenziali e attiva condivisione' }).click();

  await expect(page.locator('#active-workspace-select')).toBeVisible();
  await page.locator('#active-workspace-select').selectOption({ label: 'Spazio A (Condiviso)' });
  await expect(page.getByText('@op.regia', { exact: true })).toBeVisible();

  // Switching back to Libreria canti on Spazio A reveals Admin A's song.
  await page.getByRole('tab', { name: 'Libreria canti' }).click();
  await expect(page.getByRole('button', { name: /La Tua Bontà/ }).first()).toBeVisible();

  // Sign out and verify Operator A can sign in using ONLY username (`op.regia`).
  await page.getByRole('button', { name: 'Esci' }).click();
  await page.locator('#signin-email').fill('op.regia');
  await page.locator('#signin-password').fill('password5678');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('button', { name: /La Tua Bontà/ }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Spazio e sicurezza' }).click();
  await expect(page.getByText('Operatore A', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Utenti e ruoli' })).toHaveCount(0);
});
