import { expect, test } from '@playwright/test';

// The e2e config pins three tabs: the fixture's job search, whose project note sets a follow-up two days after "Applied",
// a reading list whose folder does not exist, and a folder of notes without any task. The offers' days come from their `history`, so
// they hold whatever day the suite runs (the year is only written once it is not the current one).

test('a pinned project gets a tab of its own, its tasks listed by the day they arrived', async ({ page }) => {
  await page.goto('/');
  const sections = page.getByRole('navigation', { name: 'Rubriques' });
  await sections.getByRole('link', { name: 'Job search' }).click();
  await expect(page).toHaveURL('/pinned/job-search');
  await expect(sections.getByRole('link', { name: 'Job search' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Job search' })).toBeVisible();
  await expect(page.getByText('DOSSIER · Projects/Job search')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Tâches par statut' })).toContainText('Interview : 1');
  await expect(page.getByText('3 tâches · Fiche du projet')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Vues' }).getByRole('link', { name: 'À relancer 1' }),
  ).toBeVisible();

  const days = page.getByRole('region');
  await expect(days).toHaveCount(3);
  await expect(days.nth(0)).toHaveAccessibleName(/^jeudi 10 décembre/);
  await expect(days.nth(1)).toHaveAccessibleName(/^mardi 8 décembre/);
  await expect(days.nth(2)).toHaveAccessibleName(/^mardi 1 décembre/);
  const acme = days.nth(1).getByRole('listitem', { name: 'Acme - Frontend developer' });
  await expect(acme.getByRole('combobox', { name: 'Statut de Acme - Frontend developer' })).toHaveValue('Applied');
  await expect(acme.getByRole('link', { name: 'link ↗' })).toHaveAttribute(
    'href',
    'https://example.com/jobs/acme-frontend',
  );
  await acme.getByRole('button', { name: 'Détails de Acme - Frontend developer' }).click();
  await expect(acme.getByRole('link', { name: 'https://example.com/jobs/acme-frontend' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Propriété' }).selectOption('location');
  await page.getByRole('combobox', { name: 'Valeur' }).selectOption('Lyon');
  await expect(page.getByRole('listitem', { name: /developer|engineer/ })).toHaveCount(1);
  await expect(page.getByText('1 sur 3')).toBeVisible();
  await page.getByRole('combobox', { name: 'Statut', exact: true }).selectOption('Applied');
  await expect(page.getByText('Rien ne passe ces filtres. Desserre un peu.')).toBeVisible();

  await page.getByRole('combobox', { name: 'Statut', exact: true }).selectOption('');
  await page.getByRole('combobox', { name: 'Propriété' }).selectOption('');
  await page.getByRole('link', { name: 'Acme - Frontend developer' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Acme - Frontend developer' })).toBeVisible();
});

test('the history lists every status change day by day', async ({ page }) => {
  await page.goto('/pinned/job-search');
  await page.getByRole('navigation', { name: 'Vues' }).getByRole('link', { name: 'Historique' }).click();
  await expect(page).toHaveURL('/pinned/job-search?view=history');
  const eleventh = page.getByRole('region', { name: /^vendredi 11 décembre/ });
  await expect(eleventh.getByRole('listitem')).toHaveText(['Interview : Initech - Node developer']);
  const ninth = page.getByRole('region', { name: /^mercredi 9 décembre/ });
  await expect(ninth.getByRole('listitem')).toHaveText([
    'Applied : Acme - Frontend developer',
    'Followed up : Initech - Node developer',
  ]);
});

test('the follow-ups list the tasks left too long in a status', async ({ page }) => {
  await page.goto('/pinned/job-search?view=followUps');
  await expect(
    page.getByRole('navigation', { name: 'Vues' }).getByRole('link', { name: /À relancer/ }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('« Applied » : relance au bout de 2 jours')).toBeVisible();
  const due = page.getByRole('listitem', { name: /developer|engineer/ });
  await expect(due).toHaveCount(1);
  await expect(due.first()).toHaveAccessibleName('Acme - Frontend developer');
  await expect(due.first()).toContainText(/\d+ jours en « Applied » · depuis le mercredi 9 décembre/);
});

test('a pinned folder with no note yet says what to create, and an unknown tab is not found', async ({ page }) => {
  await page.goto('/pinned/reading-list');
  await expect(page.getByRole('heading', { level: 1, name: 'Reading list' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Rien à suivre ici… pour l’instant.' })).toBeVisible();
  await expect(page.getByText('Le dossier Reading n’a encore aucune fiche.', { exact: false })).toBeVisible();
  // The e2e vault's names are English and its config sets no columns: a new board gets the defaults.
  await expect(page.getByText('Reading/Reading.md', { exact: false })).toContainText(
    'sans elle : To do, In progress, Done.',
  );

  const response = await page.goto('/pinned/nope');
  expect(response?.status()).toBe(404);
});

test('a pinned folder of notes without any status says it holds no task, and the header leads to the project note', async ({
  page,
}) => {
  await page.goto('/pinned/notes-only');
  await expect(page.getByRole('heading', { level: 1, name: 'Notes only' })).toBeVisible();
  await expect(page.getByText('Aucune tâche ici : aucune fiche de ce dossier n’a de propriété status.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Vues' })).toHaveCount(0);

  await page.goto('/pinned/job-search');
  await page.getByRole('link', { name: 'Fiche du projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Job search' })).toBeVisible();
});
