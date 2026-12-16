import { expect, test } from '@playwright/test';

// The fixture vault's Projects folder: Website (default columns, a sub-task, start and due dates)
// and Job search (its own columns in its project note, no dates). Its locale is English, so the
// default columns are English while the interface is French.

test('the projects tab lists each project, and a board shows its tasks by status', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Les projets' }).click();
  await expect(page).toHaveURL('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Les projets' })).toBeVisible();
  // The main content only: the fixture config also pins Job search as a header tab.
  const list = page.getByRole('main');
  await expect(list.getByRole('link', { name: /^Job search/ })).toContainText('3 tâches');
  await expect(page.getByRole('progressbar', { name: '1 tâche faite sur 3' })).toBeVisible();

  await list.getByRole('link', { name: /^Website/ }).click();
  await expect(page).toHaveURL('/projects/Website');
  await expect(page.getByRole('heading', { level: 1, name: 'Website' })).toBeVisible();
  const board = page.getByRole('group', { name: 'Tableau du projet Website' });
  await expect(board.getByRole('region')).toHaveText([/^To do/, /^In progress/, /^Done/]);
  const draft = board.getByRole('region', { name: 'To do, 1 carte' }).getByRole('article', { name: 'Draft the copy' });
  await expect(draft).toContainText('↳ /Design the homepage');
  await expect(board.getByRole('article', { name: 'Design the homepage' })).toContainText('0/1 sous-tâches faites');
  await expect(board.getByRole('article', { name: 'Launch' })).toContainText('low');
  await expect(board.getByText('Hosting notes')).toHaveCount(0);
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Les projets' }),
  ).toHaveAttribute('aria-current', 'page');
});

test("a board takes its columns from its project note, in that note's order", async ({ page }) => {
  await page.goto('/projects/Job%20search');
  const board = page.getByRole('group', { name: 'Tableau du projet Job search' });
  await expect(board.getByRole('region')).toHaveText([/^Found/, /^Applied/, /^Followed up/, /^Interview/, /^Rejected/]);
  await expect(board.getByRole('region', { name: 'Interview, 1 carte' })).toContainText('Initech - Node developer');
});

test('a task opens in a panel beside its board, with its properties, its status, its content and its history', async ({
  page,
}) => {
  await page.goto('/projects/Job%20search');
  // The title stretches over its card, but a property chip stays on top of it, so its key shows on hover.
  const chip = page.getByRole('article', { name: 'Initech - Node developer' }).getByRole('listitem').first();
  expect(
    await chip.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === node;
    }),
  ).toBe(true);
  // Pressed on its title's top left corner, the card sinks with its title and still opens the task.
  const title = (await page.getByRole('link', { name: 'Détails de Initech - Node developer' }).boundingBox())!;
  await page.mouse.move(title.x + 1, title.y + 1);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(
    '/projects/Job%20search?peek=Projects%2FJob%20search%2FInitech%20-%20Node%20developer.md',
  );
  const panel = page.getByRole('complementary', { name: 'Tâche Initech - Node developer' });
  await expect(panel.getByLabel('Statut')).toHaveValue('Interview');
  await expect(panel.getByLabel('company', { exact: true })).toHaveValue('Initech');
  await expect(panel.getByText('2026-12-09 Followed up')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Tableau du projet Job search' })).toBeVisible();

  await page.reload();
  await expect(panel).toBeVisible();
  await panel.getByRole('link', { name: 'Fermer le panneau' }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL('/projects/Job%20search');
});

test('a board card shows it can be dragged, and its chips are there to read, not to press', async ({ page }) => {
  await page.goto('/projects/Job%20search');
  const card = page.getByRole('article', { name: 'Initech - Node developer' });
  const cursor = await card.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const under = document.elementFromPoint(box.x + box.width / 2, box.y + box.height - 4)!;
    return getComputedStyle(under).cursor;
  });
  expect(cursor).toBe('grab');

  const chip = (await card.getByRole('listitem').first().boundingBox())!;
  await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2);
  await page.mouse.down();
  await expect(card).toHaveCSS('translate', '1px 1px');
  await page.mouse.up();
  await expect(page).toHaveURL('/projects/Job%20search');
});

test('on a narrow page the panel takes the place of the board or the timeline, which come back as they were', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto('/projects/Website');
  const board = page.getByRole('group', { name: 'Tableau du projet Website' });
  const panel = page.getByRole('complementary', { name: 'Tâche Launch' });
  await page.getByRole('link', { name: 'Détails de Launch' }).click();
  await expect(panel).toBeVisible();
  await expect(board).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(board).toBeVisible();

  // Opened straight on a task, the timeline has never been seen: it still opens on today.
  await page.goto('/projects/Website/timeline?peek=Projects%2FWebsite%2FLaunch.md');
  const scroller = page.locator('[data-scroller]');
  await expect(panel).toBeVisible();
  await expect(scroller).toBeHidden();
  await panel.getByRole('link', { name: 'Fermer le panneau' }).click();
  await expect(scroller).toBeVisible();
  const scrolled = () => scroller.evaluate((element) => element.scrollLeft);
  await expect.poll(scrolled).toBeGreaterThan(0);

  // Left somewhere else by the user, it is found there again: a hidden box keeps how far it was scrolled.
  const bar = page.getByRole('link', { name: /^Launch, / });
  await bar.scrollIntoViewIfNeeded();
  const left = await scrolled();
  await bar.click();
  await expect(scroller).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(scroller).toBeVisible();
  expect(await scrolled()).toBe(left);
});

test('leaving a panel with changes not saved asks first, and stays when the answer is no', async ({ page }) => {
  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FDesign%20the%20homepage.md');
  const panel = page.getByRole('complementary', { name: 'Tâche Design the homepage' });
  await panel.getByRole('button', { name: /^PROPRIÉTÉS · \d+$/ }).click();
  await panel.getByLabel('priority', { exact: true }).fill('urgent');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('link', { name: 'Détails de Launch' }).click();
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel('priority', { exact: true })).toHaveValue('urgent');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('link', { name: 'Détails de Launch' }).click();
  await expect(page.getByRole('complementary', { name: 'Tâche Launch' })).toBeVisible();
});

test("a project's notes that are not tasks open in the panel from the header, on the board and the timeline", async ({
  page,
}) => {
  await page.goto('/projects/Website/timeline');
  const menu = page.getByRole('group', { name: 'Notes du projet' });
  await menu.getByText('Notes (2)').click();
  await expect(menu.getByRole('link')).toHaveText(['Website', 'Hosting notes']);
  await menu.getByRole('link', { name: 'Hosting notes' }).click();
  await expect(page).toHaveURL('/projects/Website/timeline?peek=Projects%2FWebsite%2FHosting%20notes.md');
  const panel = page.getByRole('complementary', { name: 'Note Hosting notes' });
  await expect(panel).toContainText('A plain note of the project, not a task: it has no status.');
  await expect(panel.getByLabel('Statut')).toHaveCount(0);

  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FWebsite.md');
  const projectNote = page.getByRole('complementary', { name: 'Note Website' });
  await expect(projectNote).toContainText('FICHE DU PROJET');
  await expect(projectNote).toContainText('The new website: a homepage, its copy, and a launch.');
});

test('the timeline places dated tasks by their start and due dates, opens one in the panel, and keeps the others behind a button', async ({
  page,
}) => {
  await page.goto('/projects/Website');
  await page.getByRole('navigation', { name: 'Vues du projet' }).getByRole('link', { name: 'Frise' }).click();
  await expect(page).toHaveURL('/projects/Website/timeline');
  const timeline = page.getByRole('region', { name: 'Frise du projet Website' });
  await expect(timeline.getByRole('link', { name: /, (du|le) / })).toHaveCount(3);
  const launch = timeline.getByRole('link', { name: 'Launch, du 20 novembre au 28 novembre' });
  await expect(launch).toContainText('Done');
  const box = async (name: RegExp) => (await timeline.getByRole('link', { name }).boundingBox())!;
  const [launchBox, design] = [await box(/^Launch/), await box(/^Design the homepage/)];
  expect(launchBox.x + launchBox.width).toBeLessThan(design.x);
  await expect(timeline.getByRole('link', { name: /^Design the homepage/ })).toContainText('0\u00a0%');

  // Pressed on its top left corner, the bar sinks into its shadow and still opens its task.
  await launch.scrollIntoViewIfNeeded();
  const corner = (await launch.boundingBox())!;
  await page.mouse.move(corner.x + 1, corner.y + 1);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL('/projects/Website/timeline?peek=Projects%2FWebsite%2FLaunch.md');
  await expect(page.getByRole('complementary', { name: 'Tâche Launch' })).toContainText(
    'Domain bought and pointed at the host.',
  );
  await expect(launch).toHaveAttribute('aria-current', 'true');

  await page.goto('/projects/Job%20search/timeline');
  await expect(page.getByText('Rien sur la frise pour l’instant.')).toBeVisible();
  await expect(page.getByRole('listitem').and(page.locator('[aria-current="date"]'))).toHaveText('12');
  await page.getByText('Sans date (3)').click();
  await expect(page.getByRole('link', { name: /Acme - Frontend developer/ })).toBeVisible();
});

test('a bar keeps room for its whole title, its status and share showing only when they fit beside it', async ({
  page,
}) => {
  await page.goto('/projects/Website/timeline');
  await page.getByRole('group', { name: 'Échelle de la frise' }).getByRole('button', { name: 'Mois' }).click();
  const copy = page.getByRole('link', { name: /^Draft the copy/ });
  await copy.scrollIntoViewIfNeeded();
  const title = copy.getByText('↳ Draft the copy');
  const shown = await title.evaluate(
    (element) => element.clientWidth > 0 && element.scrollWidth <= element.clientWidth,
  );
  expect(shown).toBe(true);
});

test('dragging the timeline slides it the whole way, even when a bar slides under the spot where the drag began', async ({
  page,
}) => {
  await page.goto('/projects/Website/timeline');
  const scroller = page.locator('[data-scroller]');
  const scrolled = () => scroller.evaluate((element) => element.scrollLeft);
  // Scrolled to today once hydrated: only then does a drag reach its handler.
  await expect.poll(scrolled).toBeGreaterThan(0);
  const launch = page.getByRole('link', { name: /^Launch/ });
  await launch.scrollIntoViewIfNeeded();
  const bar = (await launch.boundingBox())!;
  const start = { x: bar.x + bar.width + 40, y: bar.y + bar.height / 2 };
  const before = await scrolled();

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y, { steps: 5 });
  await page.mouse.move(start.x + 300, start.y, { steps: 10 });
  await page.mouse.up();

  expect(before - (await scrolled())).toBe(300);
});

test('an unknown project is a 404, never a server error', async ({ page }) => {
  for (const url of ['/projects/Nowhere', '/projects/Nowhere/timeline', '/projects/..%2FInbox']) {
    expect((await page.goto(url))?.status(), url).toBe(404);
  }
  for (const url of ['/projects/%%', '/projects/a%E0%A4%A']) {
    const status = (await page.goto(url))?.status() ?? 0;
    expect([400, 404], `${url} answered ${status}`).toContain(status);
  }
});
