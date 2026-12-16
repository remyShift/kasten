import { expect, test, type Locator, type Page } from '@playwright/test';

test('the desk shows the fixture vault', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('KASTEN · TEST')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le bureau' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('12 ORPHELINES')).toBeVisible();
  await expect(page.getByRole('link', { name: 'CQRS', exact: true })).toHaveAttribute(
    'href',
    '/notes/Knowledge/Architecture/CQRS',
  );
  await expect(page.getByText('Pas encore commencé')).toBeVisible();
  await expect(page.getByText('SCHEDULED', { exact: true })).toBeVisible();
});

test('the desk is a bento: the question sits level with the daily, the loan card with the orphans to file', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const card = (label: string) => page.locator('section').filter({ hasText: label });
  await expectLevel([page.locator('form[action="/archivist"]'), card('DAILY ·')]);
  await expectLevel([card('FICHE DE PRÊT'), card('À CLASSER')]);
});

test('the loan card fits its stamps: nothing scrolls down inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const scroller = page.locator('section').filter({ hasText: 'FICHE DE PRÊT' }).locator('table').locator('..');
  const { scrollHeight, clientHeight } = await scroller.evaluate((element) => ({
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }));
  expect(scrollHeight).toBeLessThanOrEqual(clientHeight);
});

for (const width of [1440, 1201, 900, 761, 760, 640, 600, 400]) {
  test(`the loan card shows its twelve months without scrolling, ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expectTwelveMonthsInside(page.locator('section').filter({ hasText: 'FICHE DE PRÊT' }));
  });
}

test('beside the orphans, the loan card holds twelve stamps of three figures', async ({ page }) => {
  await page.setViewportSize({ width: 1201, height: 900 });
  await page.goto('/');
  const card = page.locator('section').filter({ hasText: 'FICHE DE PRÊT' });
  // The fixture vault holds too few notes for such counts. Drawn by a stylesheet: React, still starting, would put
  // back a text changed in the page.
  await page.addStyleTag({
    content: 'td > span { font-size: 0 } td > span::after { content: "888"; font-size: 14px }',
  });
  await expectTwelveMonthsInside(card);
});

test('on a narrow desk, each stamp of the loan card stands under its own month', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto('/');
  const card = page.locator('section').filter({ hasText: 'FICHE DE PRÊT' });
  const months = await Promise.all((await card.getByRole('columnheader').all()).map(boxOf));
  const stamps = await Promise.all((await card.getByRole('cell').all()).map(boxOf));
  expect(stamps).toHaveLength(months.length);
  for (const [index, month] of months.entries()) {
    expect(stamps[index]?.x).toBeCloseTo(month.x, 0);
    expect(stamps[index]?.y).toBeCloseTo(month.y + month.height, 0);
  }
});

test('what cannot be clicked lies flat, with no border and no shadow', async ({ page }) => {
  await page.goto('/');
  for (const card of [
    page.locator('form[action="/archivist"]'),
    page.locator('section').filter({ hasText: 'FICHE DE PRÊT' }),
    page.locator('section').filter({ hasText: 'À CLASSER' }),
  ]) {
    await expect(card).toHaveCSS('box-shadow', 'none');
    await expect(card).toHaveCSS('border-left-width', '0px');
    await expect(card).toHaveCSS('border-bottom-width', '0px');
  }
});

test('what can be clicked sinks into its shadow when hovered, never lifts off it', async ({ page }) => {
  await page.goto('/');
  // The plate's text sits in the metal plate, which carries the shadow.
  const plate = page.getByText('KASTEN · TEST').locator('..');
  const pile = page.locator('section').filter({ hasText: 'SUR LA PILE' }).getByRole('link').first();
  const language = page.getByRole('button', { name: 'English' });
  for (const [target, moved] of [
    [plate, plate],
    [pile, pile],
    [language, page.getByRole('group', { name: 'Langue' })],
  ] as const) {
    await expectSinksOnHover(page, target, moved);
  }
});

test('a pile card pressed on its thick top edge still opens its note, though it sinks', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('section').filter({ hasText: 'SUR LA PILE' }).getByRole('link').first();
  const href = await card.getAttribute('href');
  // Its top edge is a 5px coloured border: one pixel into it, above where a 2px border would start its strip.
  // The card is tilted, so the point is found along its own axes from its centre.
  const point = await card.evaluate((node: HTMLElement) => {
    const box = node.getBoundingClientRect();
    const tilt = new DOMMatrix(getComputedStyle(node).transform);
    const towardsTop = node.offsetHeight / 2 - 1;
    return { x: box.x + box.width / 2 - tilt.c * towardsTop, y: box.y + box.height / 2 - tilt.d * towardsTop };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(href!);
});

test('the lamp switches to the dark theme and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Éteindre la lampe' }).click();
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();
});

test('a button pressed on its top left corner still gets the click, though it sinks into its shadow', async ({
  page,
}) => {
  await page.goto('/');
  await pressCorner(page, page.getByRole('button', { name: 'Éteindre la lampe' }));
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();

  await pressCorner(page, page.getByRole('button', { name: '+ nouvelle fiche' }));
  await expect(page.getByRole('dialog', { name: 'Nouvelle fiche' })).toBeVisible();
});

test('a header control pressed on its top left corner still gets the click, though it sinks into its shadow', async ({
  page,
}) => {
  await page.goto('/drawer');
  await pressCorner(page, page.getByText('KASTEN · TEST').locator('..'));
  await expect(page).toHaveURL('/');

  await pressCorner(page, page.getByRole('button', { name: /Cherche une fiche/ }));
  await expect(page.getByRole('dialog', { name: 'Chercher une fiche' })).toBeVisible();
  await page.keyboard.press('Escape');

  await pressCorner(page, page.getByRole('button', { name: 'English' }));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

async function expectTwelveMonthsInside(card: Locator) {
  const frame = await boxOf(card);
  const months = await card.getByRole('columnheader').all();
  const stamps = await card.locator('td > span').all();
  expect([months.length, stamps.length]).toEqual([12, 12]);
  for (const part of [...months, ...stamps]) {
    const box = await boxOf(part);
    expect(box.x, 'starts in the card').toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width, 'ends in the card').toBeLessThanOrEqual(frame.x + frame.width);
  }
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('the target is not on screen');
  return box;
}

async function pressCorner(page: Page, target: Locator) {
  const box = await boxOf(target);
  await page.mouse.move(box.x + 1, box.y + 1);
  await page.mouse.down();
  await page.mouse.up();
}

async function expectSinksOnHover(page: Page, target: Locator, moved: Locator) {
  await page.mouse.move(0, 0);
  const rest = await pose(moved);
  await target.hover();
  await expect.poll(async () => (await pose(moved)).x).toBeGreaterThan(rest.x);
  const hovered = await pose(moved);
  expect(hovered.y, 'moves down').toBeGreaterThan(rest.y);
  expect(hovered.shadow, 'shrinks its shadow').toBeLessThan(rest.shadow);
}

/** Where an element stands on the page (hovering may scroll it into view), and how far its solid shadow reaches. */
async function pose(element: Locator) {
  return element.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const offsets = getComputedStyle(node).boxShadow.match(/(-?\d+)px (-?\d+)px 0px(?: 0px)?(?!.*inset)/);
    return { x: box.x + window.scrollX, y: box.y + window.scrollY, shadow: offsets ? Number(offsets[1]) : 0 };
  });
}

async function expectLevel(cards: Locator[]) {
  const boxes = await Promise.all(cards.map(async (card) => card.boundingBox()));
  const tops = boxes.map((box) => Math.round(box?.y ?? -1));
  const bottoms = boxes.map((box) => Math.round((box?.y ?? 0) + (box?.height ?? 0)));
  expect(new Set(tops).size, `tops ${tops.join(', ')}`).toBe(1);
  expect(new Set(bottoms).size, `bottoms ${bottoms.join(', ')}`).toBe(1);
}
