import { expect, type Page } from '@playwright/test';

export async function addRecipe(page: Page, name: string, lines: string[]) {
  await page.goto('./#/recipes/new');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Ingredients, one per line').fill(lines.join('\n'));
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Recipes', exact: true })).toBeVisible();
}

export async function plan(page: Page, name: string, day: string) {
  await page.goto('./#/week');
  await page.getByRole('button', { name: `Add dinner on ${day}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}.* Serves`) }).click();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

export async function quickAdd(page: Page, ...items: string[]) {
  await page.goto('./#/list');
  const main = page.locator('main');
  await expect(main.getByRole('listitem').or(main.getByRole('heading', { level: 2 })).first()).toBeVisible();
  for (const item of items) {
    const before = await main.innerText();
    await page.getByLabel('Add an item').fill(item);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    // It is on the list once the list looks different. "Move all" moves what is shown.
    await expect.poll(() => main.innerText(), { message: `${item} is added` }).not.toBe(before);
  }
}

/** Moves everything on the quick list to the detailed one, which then opens. */
export async function moveAll(page: Page) {
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await page.getByRole('button', { name: /^Move .* to detailed$/ }).click();
  await expect(page.getByRole('heading', { name: 'Detailed list' })).toBeVisible();
}

export const row = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name });
export const total = (page: Page) => page.getByRole('region', { name: 'Total' });

/** One of a few choices in Settings. It shows as chosen once it is saved. */
export async function choose(page: Page, name: string) {
  const one = page.getByRole('radio', { name, exact: true });
  await one.click();
  await expect(one).toBeChecked();
}

/** Most tests are about both lists. By itself, the app has one list where no prices are kept up to date. */
export async function bothLists(page: Page) {
  await page.goto('./#/settings');
  await choose(page, 'Always');
  await expect(page.getByRole('link', { name: 'Detailed', exact: true })).toBeVisible();
}

/** Nothing scrolls sideways, and everything that can be tapped is big enough. */
export async function fits(page: Page, screen: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${screen} scrolls sideways`).toBeLessThanOrEqual(0);
  const small = await page
    .locator('button:visible, nav a:visible, a.button:visible, select:visible')
    .evaluateAll((all) =>
      all
        .map((e) => ({ name: e.getAttribute('aria-label') ?? e.textContent, box: e.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 43.9 || box.width < 43.9)
        .map(({ name, box }) => `${name} ${box.width}x${box.height}`),
    );
  expect(small, screen).toEqual([]);
  const wrapped = await page
    .locator('button.button:visible, a.button:visible')
    .evaluateAll((all) => all.filter((e) => e.getBoundingClientRect().height > 52).map((e) => e.textContent));
  expect(wrapped, `${screen} has a button on two lines`).toEqual([]);
}

export async function pasteReceipt(page: Page, text: string) {
  await page.goto('./#/spending/new');
  await page.getByText('Paste the text instead').click();
  await page.getByLabel('Text of the receipt').fill(text);
  await page.getByRole('button', { name: 'Read the text' }).click();
}
