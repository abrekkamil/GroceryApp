import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function addRecipe(page: Page, name: string, lines: string[]) {
  await page.goto('./#/recipes/new');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Ingredients, one per line').fill(lines.join('\n'));
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { name: 'Recipes', exact: true })).toBeVisible();
}

async function plan(page: Page, name: string, day: string) {
  await page.goto('./#/week');
  await page.getByRole('button', { name: `Add dinner on ${day}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}.* Serves`) }).click();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

async function quickAdd(page: Page, ...items: string[]) {
  await page.goto('./#/list');
  for (const item of items) {
    await page.getByLabel('Add an item').fill(item);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
}

/** Moves everything on the quick list to the detailed one, which then opens. */
async function moveAll(page: Page) {
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await page.getByRole('button', { name: /^Move .* to detailed$/ }).click();
  await expect(page.getByRole('heading', { name: 'Detailed list' })).toBeVisible();
}

const row = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name });
const total = (page: Page) => page.getByRole('region', { name: 'Total' });

// The prices found on 23 December 2026 are used for 14 days, so the tests fix the date.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T10:00:00')));

test('two recipes become one list, and ticks are remembered', async ({ page }) => {
  await addRecipe(page, 'Soup', ['3 onions', 'Sale q.b.']);
  await addRecipe(page, 'Ragu', ['2 cipolle', '400 g spaghetti']);
  await plan(page, 'Soup', 'Monday');
  await plan(page, 'Ragu', 'Thursday');

  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  const onions = row(page, 'Onion, 5 (750 g)');
  await expect(onions).toBeVisible();
  await expect(page.getByText('Soup, Ragu')).toBeVisible();
  await onions.click();
  await expect(onions).toBeChecked();

  await page.reload();
  await expect(row(page, 'Onion, 5 (750 g)')).toBeChecked();
  await expect(row(page, 'Spaghetti, 400 g')).not.toBeChecked();
});

test('changing servings changes the list', async ({ page }) => {
  await addRecipe(page, 'Soup', ['4 onions']);
  await plan(page, 'Soup', 'Tuesday');
  await page.getByRole('button', { name: 'Fewer servings' }).click();
  await page.getByRole('button', { name: 'Fewer servings' }).click();
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(row(page, 'Onion, 2 (300 g)')).toBeVisible();
});

test('cupboard items join the list only when needed', async ({ page }) => {
  await addRecipe(page, 'Sugo', ['2 cucchiai di olio', '1 onion']);
  await plan(page, 'Sugo', 'Monday');
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Check the cupboard' })).toBeVisible();
  await expect(row(page, /Olive oil/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Need it' }).click();
  await expect(row(page, 'Olive oil, 30 ml')).toBeVisible();
});

test('buying more after a recipe is added shows only the difference', async ({ page }) => {
  await addRecipe(page, 'Soup', ['2 onions']);
  await addRecipe(page, 'Tart', ['3 onions']);
  await plan(page, 'Soup', 'Monday');
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await row(page, 'Onion, 2 (300 g)').click();
  await expect(row(page, 'Onion, 2 (300 g)')).toBeChecked();
  await plan(page, 'Tart', 'Friday');
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(row(page, 'Onion, 450 g')).not.toBeChecked();
  await expect(page.getByText('300 g already bought')).toBeVisible();
});

test('the list shows what it costs, and what has no price', async ({ page }) => {
  await addRecipe(page, 'Dinner', ['400 g spaghetti', '300 g butter', '200 g rocket']);
  await plan(page, 'Dinner', 'Thursday');
  await moveAll(page);
  await expect(total(page)).toContainText('£4.18');
  await expect(total(page)).toContainText('No price1');

  await page.getByRole('button', { name: 'Add a price for Rocket' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('textbox', { name: 'Price', exact: true })).toBeFocused();
  await sheet.getByRole('textbox', { name: 'Price', exact: true }).fill('0,90');
  await sheet.getByRole('button', { name: 'Save price' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(total(page)).toContainText('No price0');
  await expect(total(page)).toContainText('£5.08');

  await row(page, 'Spaghetti, 400 g').click();
  await expect(total(page)).toContainText('1 of 3');
  await page.getByLabel('Store').selectOption('Aldi');
  await expect(total(page)).toContainText('£3.98');
});

test('an item shows where to buy it, with the source and date of each price', async ({ page }) => {
  await quickAdd(page, '500 g beef mince');
  await moveAll(page);
  await expect(page.getByText('£3.09 at Aldi or Asda')).toBeVisible();
  await page.getByRole('button', { name: 'Details of Beef mince' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('£3.50', { exact: true })).toBeVisible();
  await expect(sheet.getByText('Cheapest', { exact: true })).toHaveCount(2);
  await expect(sheet.getByText(/Found online 23 Dec/)).toHaveCount(4);
});

test('a low price that is only an offer says so', async ({ page }) => {
  await quickAdd(page, '500 g carrots');
  await moveAll(page);
  await expect(page.getByText('£0.07 at Asda (offer)')).toBeVisible();
});

test('online prices stop being used when they are too old', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-07T10:00:00'));
  await quickAdd(page, '250 g butter');
  await moveAll(page);
  await expect(page.getByRole('button', { name: 'Add a price for Butter' })).toBeVisible();
  await expect(total(page)).toContainText('£0.00');
});

test('stores are compared on the items they all have', async ({ page }) => {
  await addRecipe(page, 'Dinner', ['400 g spaghetti', '200 g butter', '500 g beef mince', '400 g chickpeas']);
  await plan(page, 'Dinner', 'Thursday');
  await moveAll(page);
  await page.getByRole('link', { name: /3 of 4 items can be compared/ }).click();
  await expect(page.getByText('Totals for the 3 of 4 items that can be compared at every store.')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Buy everything at Aldi' })).toContainText('Cheapest£5.22');
  await page.getByRole('button', { name: 'Buy everything at Aldi' }).click();
  await expect(page.getByText('Used for your whole list now')).toBeVisible();
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page.getByLabel('Store')).toHaveValue('aldi');
});

test('what is at home comes off the list, and shopping is put away', async ({ page }) => {
  await addRecipe(page, 'Risotto', ['320 g rice', '2 onions']);
  await plan(page, 'Risotto', 'Thursday');
  await page.getByRole('link', { name: 'At home' }).click();
  await page.getByLabel('Add something you have').fill('1 kg rice');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Change Long grain rice' })).toContainText('1 kg');

  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(page.getByText('Already at home')).toBeVisible();
  await expect(row(page, /rice/)).toHaveCount(0);
  await row(page, 'Onion, 2 (300 g)').click();
  await page.getByRole('button', { name: 'Put away 1 item' }).click();
  await expect(page.getByRole('button', { name: 'Change Onion' })).toContainText('300 g');

  await page.getByRole('link', { name: 'Week' }).click();
  await page.getByRole('button', { name: 'Mark Risotto as cooked' }).click();
  await expect(page.getByText('Cooked for 4')).toBeVisible();
  await page.getByRole('link', { name: 'At home' }).click();
  await expect(page.getByRole('button', { name: 'Change Long grain rice' })).toContainText('680 g');
  await expect(page.getByRole('button', { name: 'Change Onion' })).toHaveCount(0);
});

test('food to use soon is shown first', async ({ page }) => {
  await page.goto('./#/home');
  await page.getByLabel('Add something you have').fill('500 g yogurt');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Change Natural yogurt' }).click();
  await page.getByLabel('Use by (optional)').fill('2026-12-25');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Use soon' })).toBeVisible();
  await expect(page.getByText('Use by 25 Dec')).toBeVisible();
});

test('a dish is found by search and planned with its ingredients', async ({ page }) => {
  await page.goto('./#/week');
  await page.getByRole('button', { name: 'Add dinner on Thursday' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Search recipes').fill('ragu');
  await sheet.getByRole('button', { name: /^Pasta with ragù/ }).click();
  await expect(sheet.getByText('Beef and pork mince')).toBeVisible();
  await expect(sheet.getByText('400 g', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Fewer servings' }).click();
  await sheet.getByRole('button', { name: 'Fewer servings' }).click();
  await expect(sheet.getByText('200 g', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Add to Thursday dinner' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Pasta with ragù' })).toBeVisible();

  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(row(page, 'Beef and pork mince, 200 g')).toBeVisible();
  await expect(row(page, 'Tagliatelle, 160 g')).toBeVisible();
});

test('going back from a dish keeps the search', async ({ page }) => {
  await page.goto('./#/week');
  await page.getByRole('button', { name: 'Add lunch on Friday' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Search recipes').fill('aubergine');
  await sheet.getByRole('button', { name: /^Aubergine parmigiana/ }).click();
  await sheet.getByRole('button', { name: 'Back to the search' }).click();
  await expect(sheet.getByLabel('Search recipes')).toHaveValue('aubergine');
  await expect(sheet.getByRole('button', { name: /^Aubergine parmigiana/ })).toBeVisible();
});

test('a dish can be planned or saved from the recipes screen', async ({ page }) => {
  await page.goto('./#/recipes');
  await page.getByLabel('Search recipes').fill('tiramisù');
  await page.getByRole('button', { name: /^Tiramisu/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Save to my recipes' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Tiramisu/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Tiramisu/ })).toHaveCount(0);

  await page.getByLabel('Search recipes').fill('carbonara');
  await page.getByRole('button', { name: /^Spaghetti carbonara/ }).click();
  await sheet.getByLabel('Day').selectOption({ label: 'Saturday 26 Dec' });
  await sheet.getByRole('radio', { name: 'Lunch' }).check();
  await sheet.getByRole('button', { name: 'Add to the week' }).click();
  await expect(page.getByRole('heading', { name: 'Week', exact: true })).toBeVisible();
  const saturday = page.getByRole('listitem').filter({ hasText: 'Saturday' });
  await expect(saturday).toContainText('Lunch');
  await expect(saturday.getByRole('link', { name: 'Spaghetti carbonara' })).toBeVisible();
});

test('a dish that is not there can be written by hand', async ({ page }) => {
  await page.goto('./#/recipes');
  await page.getByLabel('Search recipes').fill('Grandma stew');
  await expect(page.getByText('No recipe found for "Grandma stew"')).toBeVisible();
  await page.getByRole('button', { name: 'Write it yourself' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Grandma stew');
});

test('an unknown ingredient is never merged without asking', async ({ page }) => {
  await page.goto('./#/recipes/new');
  await page.getByLabel('Name', { exact: true }).fill('Stir fry');
  await page.getByLabel('Ingredients, one per line').fill('2 tbsp avocado oil');
  await expect(page.getByText('Not recognised', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Choose from list' }).click();
  await page.getByLabel(/is the same as/).selectOption({ label: 'Sunflower oil / Olio di semi di girasole' });
  await expect(page.getByText('Every ingredient was recognised.')).toBeVisible();
});

test('a new ingredient can be saved with both names', async ({ page }) => {
  await page.goto('./#/recipes/new');
  await page.getByLabel('Ingredients, one per line').fill('200 g dragon fruit\n100 g di pitaya');
  await page.getByRole('button', { name: 'Save as new' }).first().click();
  await page.getByLabel('Italian name (optional)').fill('Pitaya');
  await page.getByLabel('Aisle').selectOption('Fruit and vegetables');
  await page.getByRole('button', { name: 'Save ingredient' }).click();
  await expect(page.getByText('Every ingredient was recognised.')).toBeVisible();
});

test('Italy shows the Italian name first and the English one below', async ({ page }) => {
  await quickAdd(page, '2 onions');
  await expect(row(page, 'Onion, 2 (300 g)')).toBeVisible();
  await moveAll(page);
  await page.getByLabel('Country').selectOption('Italy');
  await expect(row(page, 'Cipolla, 2 (300 g)')).toBeVisible();
  await expect(page.getByText('Onion', { exact: true })).toBeVisible();
});

test('half-typed recipes survive leaving the screen', async ({ page }) => {
  await page.goto('./#/recipes/new');
  await page.getByLabel('Ingredients, one per line').fill('3 onions');
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await page.goto('./#/recipes/new');
  await expect(page.getByLabel('Ingredients, one per line')).toHaveValue('3 onions');
});

test('a backup can be saved and restored on an empty phone', async ({ page, browser }) => {
  await addRecipe(page, 'Soup', ['3 onions']);
  await page.goto('./#/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const path = await (await download).path();
  expect(JSON.parse(readFileSync(path, 'utf8')).app).toBe('shopping-app');

  const other = await browser.newPage();
  await other.goto('./#/settings');
  await other.getByLabel('Restore a backup').setInputFiles(path);
  await expect(other.getByText(/restored/)).toBeVisible();
  await other.goto('./#/recipes');
  await expect(other.getByRole('link', { name: /Soup/ })).toBeVisible();
});

/** Nothing scrolls sideways, and everything that can be tapped is big enough. */
async function fits(page: Page, screen: string) {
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

test('fits a small phone, with targets big enough to tap', async ({ page }) => {
  await addRecipe(page, 'Pasta al forno con melanzane e mozzarella', [
    '400 g rigatoni',
    '3 onions',
    '200 g onions',
    '700 g passata di pomodoro',
    '2 tbsp supercalifragilistico sconosciuto',
  ]);
  await plan(page, 'Pasta al forno', 'Wednesday');
  await page.goto('./#/home');
  await page.getByLabel('Add something you have').fill('1 kg supercalifragilistico');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  for (const screen of ['list', 'week', 'recipes', 'recipes/new', 'home', 'settings']) {
    await page.goto(`./#/${screen}`);
    await expect(page.locator('h1')).toBeVisible();
    await fits(page, screen);
  }

  await page.goto('./#/week');
  await page.getByRole('button', { name: 'Add dinner on Wednesday' }).click();
  const sheet = page.getByRole('dialog');
  const sideways = () => sheet.evaluate((d) => d.scrollWidth - d.clientWidth);
  await fits(page, 'the search');
  expect(await sideways(), 'the search scrolls sideways').toBeLessThanOrEqual(0);
  await sheet.getByLabel('Search recipes').fill('pesto, potatoes');
  await sheet.getByRole('button', { name: /^Trofie/ }).click();
  await expect(sheet.getByRole('button', { name: 'Back to the search' })).toBeVisible();
  await fits(page, 'a dish');
  expect(await sideways(), 'a dish scrolls sideways').toBeLessThanOrEqual(0);
});

test('the lists fit a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await quickAdd(page, '700 g passata di pomodoro', 'bananas', '2 supercalifragilistico sconosciuto');
  await expect(row(page, /supercali/i)).toBeVisible();
  await fits(page, 'the quick list');
  await page.getByRole('button', { name: 'Details of Banana' }).click();
  const sheet = page.getByRole('dialog');
  const sideways = () => sheet.evaluate((d) => d.scrollWidth - d.clientWidth);
  await fits(page, 'an item');
  expect(await sideways(), 'an item scrolls sideways').toBeLessThanOrEqual(0);
  await sheet.getByRole('button', { name: 'Choose Bananas, 5 at Aldi' }).click();
  await moveAll(page);
  await fits(page, 'the detailed list');
  await page.getByRole('button', { name: 'Find a product' }).click();
  await sheet.getByLabel('Search products').fill('6 bananas');
  await expect(sheet.getByRole('button', { name: /at Tesco/ })).toBeVisible();
  await fits(page, 'the finder');
  expect(await sideways(), 'the finder scrolls sideways').toBeLessThanOrEqual(0);
  await page.goto('./#/compare');
  await expect(page.getByRole('heading', { name: 'Compare stores' })).toBeVisible();
  await fits(page, 'comparing');
});

test('the quick list takes one thing after another, without prices', async ({ page }) => {
  await page.goto('./#/list');
  const field = page.getByLabel('Add an item');
  for (const item of ['milk', '6 bananas', 'dragon fruit']) {
    await field.fill(item);
    await field.press('Enter');
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();
  }
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await expect(page.locator('main')).not.toContainText('£');
  await expect(page.locator('main')).not.toContainText('Add price');
});

test('searching banana offers the bananas of every store, and one can be chosen', async ({ page }) => {
  await page.goto('./#/detailed');
  await page.getByRole('button', { name: 'Find a product' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('Search products')).toBeFocused();
  await sheet.getByLabel('Search products').fill('6 banana');
  await expect(sheet.getByRole('button', { name: /^Choose Bananas.* at (Tesco|Aldi|Asda|Morrisons)$/ })).toHaveCount(4);
  await expect(sheet.getByText('£0.68', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: /at Aldi$/ }).click();
  await expect(sheet.getByRole('status')).toHaveText('On your detailed list: Banana, from Aldi.');

  // It stays open for the next one.
  await expect(sheet.getByLabel('Search products')).toHaveValue('');
  await sheet.getByLabel('Search products').fill('butter');
  await sheet.getByRole('button', { name: /^Choose Butter.* at Tesco$/ }).click();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: /Aldi/ })).toContainText('£1.56');
  await expect(page.getByRole('heading', { name: /Tesco/ })).toContainText('£1.95');
  await expect(total(page)).toContainText('£3.51');
});

test('a store with no price says so, and can still be chosen', async ({ page }) => {
  await inItaly(page);
  await page.getByRole('button', { name: 'Find a product' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Search products').fill('banana');
  await expect(sheet.getByRole('button', { name: /^Choose / })).toHaveCount(1);
  await expect(sheet.getByText('No price yet')).toHaveCount(2);
  await sheet.getByRole('button', { name: 'Buy it at Conad, no price yet' }).click();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Add a price for Banana' })).toBeVisible();
  await expect(total(page)).toContainText('€0.00');
  await expect(total(page)).toContainText('No price1');
});

test('says so when something typed quickly is on the detailed list or at home already', async ({ page }) => {
  await page.goto('./#/home');
  await page.getByLabel('Add something you have').fill('rice');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await quickAdd(page, 'butter');
  await moveAll(page);
  await quickAdd(page, '250 g butter');
  await expect(page.getByRole('status').getByText('Added to your detailed list, where you already have it: Butter.')).toBeVisible();
  await quickAdd(page, 'rice');
  await expect(page.getByRole('status').getByText(/You have this at home: Long grain rice/)).toBeVisible();
});

test('something unknown can be added as it is', async ({ page }) => {
  await page.goto('./#/detailed');
  await page.getByRole('button', { name: 'Find a product' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Search products').fill('bana');
  await expect(sheet.getByRole('button', { name: /^Banana/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /as it is/ })).toHaveCount(0);
  await sheet.getByLabel('Search products').fill('zzz cleaner');
  await sheet.getByRole('button', { name: 'Add "zzz cleaner" as it is' }).click();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(row(page, /zzz cleaner/i)).toBeVisible();
});

test('a recipe goes to the quick list, and items move to the detailed one and back', async ({ page }) => {
  await addRecipe(page, 'Dinner', ['400 g spaghetti', '250 g butter']);
  await plan(page, 'Dinner', 'Thursday');
  await page.getByRole('link', { name: 'Detailed' }).click();
  await expect(page.getByText('2 items are waiting on your quick list.')).toBeVisible();
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await page.getByRole('button', { name: 'Details of Butter' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /at Aldi$/ }).first().click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(1);

  await page.getByRole('link', { name: 'Detailed' }).click();
  await expect(page.getByRole('button', { name: 'Price of Butter: £1.85' })).toBeVisible();
  await page.getByRole('link', { name: /1 more on your quick list/ }).click();
  await page.getByRole('link', { name: 'Detailed' }).click();
  await page.getByRole('button', { name: 'Details of Butter' }).click();
  await sheet.getByRole('button', { name: 'Back to the quick list' }).click();
  await page.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(2);
});

test('saying how many of something already written down does not count it twice', async ({ page }) => {
  await quickAdd(page, 'milk');
  await page.getByRole('link', { name: 'Detailed' }).click();
  await page.getByRole('button', { name: 'Find a product' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Search products').fill('4 milk');
  await sheet.getByRole('button', { name: /at Tesco$/ }).click();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(row(page, 'Semi-skimmed milk, 4 packs')).toBeVisible();
  await expect(page.getByText('plus extra')).toHaveCount(0);
  await expect(total(page)).toContainText('£7.00');
});

test('packs and loose food show a price too', async ({ page }) => {
  await quickAdd(page, '2 milk', 'bananas');
  await moveAll(page);
  await expect(page.getByRole('button', { name: 'Price of Semi-skimmed milk: £3.50' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Price of Banana: £0.95 per kg' })).toBeVisible();
  await expect(total(page)).toContainText('No price or amount1');
  await page.getByRole('button', { name: 'Details of Banana' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Change', exact: true }).click();
  await sheet.getByLabel('Item and amount').fill('2 kg bananas');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet.getByText('You need 2 kg')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(total(page)).toContainText('£5.40');
});

const RECEIPT = `UNICOOP FIRENZE
BANANE     1,24
0,826 kg x 1,50 €/kg
PASSATA MUTTI 700G     3,18
2 x 1,59
SHOPPER BIO     0,10
TOTALE     4,52
24/12/2026`;

async function pasteReceipt(page: Page, text: string) {
  await page.goto('./#/spending/new');
  await page.getByText('Paste the text instead').click();
  await page.getByLabel('Text of the receipt').fill(text);
  await page.getByRole('button', { name: 'Read the text' }).click();
}
const inItaly = async (page: Page) => {
  await page.goto('./#/detailed');
  await page.getByLabel('Country').selectOption('IT');
};

test('a receipt gives prices to the list and shows what was spent', async ({ page }) => {
  await inItaly(page);
  await pasteReceipt(page, RECEIPT);
  await expect(page.getByLabel('Shop', { exact: true })).toHaveValue('unicoop-firenze');
  await expect(page.getByLabel('Total paid')).toHaveValue('4.52');
  await expect(page.getByText('The items add up to the total.')).toBeVisible();
  // A brand is only suggested, so one tap is needed.
  await expect(page.getByRole('button', { name: 'Save receipt and 1 price' })).toBeVisible();
  await page.getByRole('button', { name: 'Same as Passata' }).click();
  await page.getByRole('button', { name: 'Save receipt and 2 prices' }).click();

  await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Spent' })).toContainText('€4.52');
  await expect(page.getByRole('listitem').filter({ hasText: '21 to 27 Dec' })).toContainText('€4.52');

  await quickAdd(page, '2 kg banane');
  await moveAll(page);
  await page.getByLabel('Store').selectOption('unicoop-firenze');
  await expect(page.getByRole('button', { name: 'Price of Banana: €3.00' })).toBeVisible();
});

test('prices that do not add up have to be checked first', async ({ page }) => {
  await inItaly(page);
  await pasteReceipt(page, 'COOP\nPASSATA 700G     2,19\nPANE 500G     4%     130\nTOTALE     4,09');
  await expect(page.getByText('The items come to €0.60 less than the total.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save receipt without prices' })).toBeVisible();
  await expect(page.getByText('Check the price')).toHaveCount(1);

  await page.getByRole('button', { name: 'Change PASSATA 700G' }).click();
  await page.getByRole('dialog').getByLabel('Price paid').fill('2,79');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('The items add up to the total.')).toBeVisible();
  await expect(page.getByText('Check the price')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save receipt and 2 prices' })).toBeVisible();
});

test('a half checked receipt is still there after the app was closed', async ({ page }) => {
  await inItaly(page);
  await pasteReceipt(page, RECEIPT);
  await page.getByRole('button', { name: 'Same as Passata' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save receipt and 2 prices' })).toBeVisible();
});

test('a receipt can be deleted, and the same one is noticed', async ({ page }) => {
  await inItaly(page);
  await pasteReceipt(page, RECEIPT);
  await page.getByRole('button', { name: 'Save receipt and 1 price' }).click();
  await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible();
  await pasteReceipt(page, RECEIPT);
  await expect(page.getByText('This receipt looks already saved')).toBeVisible();
  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Start again' }).click();

  await page.goto('./#/spending');
  await page.getByRole('button', { name: /^Unicoop Firenze/ }).click();
  await page.getByRole('button', { name: 'Delete receipt' }).click();
  await expect(page.getByText('No receipts yet')).toBeVisible();
});

test('reads a photo on the phone, without sending it anywhere', async ({ page }) => {
  const elsewhere: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || !/^(http:\/\/localhost:4173\/|data:|blob:)/.test(r.url())) elsewhere.push(r.url());
  });
  await inItaly(page);
  await page.goto('./#/spending/new');
  await page.getByLabel('Take or choose a photo').setInputFiles('e2e/receipt.jpg');
  await expect(page.getByLabel('Total paid')).toHaveValue('25.21', { timeout: 15_000 });
  await expect(page.getByLabel('Shop', { exact: true })).toHaveValue('unicoop-firenze');
  await expect(page.getByText('The items add up to the total.')).toBeVisible();
  await page.getByRole('button', { name: 'Change BANANE' }).click();
  await expect(page.getByRole('img', { name: 'This line in the photo' })).toBeVisible();
  expect(elsewhere).toEqual([]);
});

test('checking a receipt fits a small phone too', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await pasteReceipt(page, RECEIPT.replace('1,24', '9 24').replace('SHOPPER BIO', 'SUPERCALIFRAGILISTICO SCONOSCIUTO BIO'));
  await expect(page.getByRole('button', { name: /^Save receipt/ })).toBeVisible();
  await fits(page, 'a receipt');
  await page.getByRole('button', { name: /^Save receipt/ }).click();
  await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible();
  await fits(page, 'spending');
});

test('asks for the total when it was not read', async ({ page }) => {
  await inItaly(page);
  await pasteReceipt(page, 'COOP\nPASSATA 700G     2,79');
  await expect(page.getByRole('button', { name: 'Type the total to save' })).toBeDisabled();
  await page.getByLabel('Total paid').fill('2,79');
  await expect(page.getByRole('button', { name: 'Save receipt and 1 price' })).toBeEnabled();
});

test('reads a photo without a signal once the reader has been used', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot test offline pages in WebKit. Check on a real iPhone.');
  const read = async () => {
    await page.goto('./#/spending/new');
    await page.getByLabel('Take or choose a photo').setInputFiles('e2e/receipt.jpg');
    await expect(page.getByLabel('Total paid')).toHaveValue('25.21', { timeout: 15_000 });
  };
  page.on('dialog', (d) => void d.accept());
  await inItaly(page);
  await read();
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await read();
});

test('opens and ticks without a signal', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot test offline pages in WebKit. Check on a real iPhone.');
  await addRecipe(page, 'Soup', ['3 onions']);
  await plan(page, 'Soup', 'Monday');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto('./#/list');
  await page.reload();
  await row(page, 'Onion, 3 (450 g)').click();
  // A tick is shown once it is saved.
  await expect(row(page, 'Onion, 3 (450 g)')).toBeChecked();
  await page.reload();
  await expect(row(page, 'Onion, 3 (450 g)')).toBeChecked();
});

test('apples can be Gala or Pink Lady, with the price of that kind', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00'));
  await page.goto('./#/list');
  await page.getByLabel('Add an item').fill('4 apples');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Details of Apple' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Any kind' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('button', { name: /^Choose Gala apples, 6 at Aldi/ })).toBeVisible();

  await sheet.getByRole('button', { name: 'Pink Lady', exact: true }).click();
  await expect(sheet.getByRole('heading', { name: /^Pink Lady apples/ })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Gala apples/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: /^Choose Pink Lady apples, 6 at Aldi/ }).click();
  await page.getByRole('link', { name: 'Detailed', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Price of Pink Lady apples: £2.85' })).toBeVisible();

  // A kind without a price says so, and takes one for a pack of six.
  await page.getByRole('button', { name: 'Details of Pink Lady apples' }).click();
  await sheet.getByRole('button', { name: 'Jazz', exact: true }).click();
  await expect(sheet.getByText('No price yet')).toHaveCount(4);
  await sheet.getByRole('button', { name: 'Add a price at Aldi' }).click();
  await sheet.getByPlaceholder('0.00').fill('2.20');
  await sheet.getByLabel('Pack size (optional)').fill('6');
  await expect(sheet.getByLabel('Pack size unit')).toHaveValue('piece');
  await sheet.getByRole('button', { name: 'Save price' }).click();
  await expect(sheet.getByRole('button', { name: /^Choose Jazz apples, 6 at Aldi/ })).toContainText('£2.20');
});

test('a second kind found by searching goes on the list next to the first', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00'));
  await page.goto('./#/detailed');
  await page.getByRole('button', { name: 'Find a product' }).click();
  const sheet = page.getByRole('dialog');
  const search = sheet.getByLabel('Search products');
  await search.fill('gala');
  await sheet.getByRole('button', { name: /^Choose Gala apples.* at Aldi/ }).click();
  await expect(sheet.getByRole('status')).toHaveText('On your detailed list: Gala apples, from Aldi.');
  await search.fill('2 apples');
  await sheet.getByRole('button', { name: 'Pink Lady', exact: true }).click();
  await sheet.getByRole('button', { name: /^Choose Pink Lady apples.* at Morrisons/ }).click();
  await expect(sheet.getByRole('status')).toHaveText('On your detailed list: Pink Lady apples, from Morrisons.');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Details of Gala apples' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Details of Pink Lady apples' })).toContainText('300 g');
});

/** Drags a row sideways with the mouse, which both browsers treat like a finger. */
async function drag(page: Page, name: string | RegExp, by: number) {
  const item = row(page, name).locator('xpath=ancestor::li');
  // Clear of the message at the bottom.
  await item.evaluate((li) => li.scrollIntoView({ block: 'center' }));
  const box = (await item.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by / 2, y + 2, { steps: 4 });
  await page.mouse.move(x + by, y + 3, { steps: 4 });
  await page.mouse.up();
}

test('swiping left deletes an item, and undo brings it back', async ({ page }) => {
  await quickAdd(page, 'milk', 'butter');
  await drag(page, 'Butter', -200);
  await expect(row(page, 'Butter')).toHaveCount(0);
  await expect(row(page, 'Semi-skimmed milk')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, 'Butter')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);

  await drag(page, 'Butter', -200);
  await expect(row(page, 'Butter')).toHaveCount(0);
  await page.reload();
  await expect(row(page, 'Semi-skimmed milk')).toBeVisible();
  await expect(row(page, 'Butter')).toHaveCount(0);
});

test('a deleted item does not slide back into view', async ({ page }) => {
  await quickAdd(page, 'milk', 'butter');
  await expect(row(page, 'Butter')).toBeVisible();
  // Looks at every frame: once the row has left, it must stay away.
  await page.evaluate(() => {
    const seen = { gone: false, back: false };
    Object.assign(window, { seen });
    const look = () => {
      const butter = [...document.querySelectorAll('.swipe > .row')].find((r) => r.textContent?.includes('Butter'));
      const right = butter?.getBoundingClientRect().right ?? 0;
      if (right < 40) seen.gone = true;
      else if (seen.gone) seen.back = true;
      requestAnimationFrame(look);
    };
    look();
  });
  await drag(page, 'Butter', -200);
  await expect(row(page, 'Butter')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { seen: object }).seen)).toEqual({ gone: true, back: false });
});

test('swiping right ticks an item, bought or already at home', async ({ page }) => {
  await quickAdd(page, '250 g butter', 'milk');
  await moveAll(page);
  await expect(total(page)).toContainText('£3.70');
  await drag(page, 'Butter, 250 g', 200);
  await expect(row(page, 'Butter, 250 g')).toBeChecked();
  await expect(total(page)).toContainText('Left to buy£1.75');

  await page.getByRole('button', { name: 'I already had it' }).click();
  await expect(row(page, 'Butter, 250 g')).toHaveCount(0);
  await expect(total(page)).toContainText('0 of 1');
  await page.goto('./#/home');
  await expect(page.getByText('Butter')).toBeVisible();

  await page.goto('./#/detailed');
  await drag(page, 'Semi-skimmed milk', 200);
  await expect(row(page, 'Semi-skimmed milk')).toBeChecked();
  await drag(page, 'Semi-skimmed milk', 200);
  await expect(row(page, 'Semi-skimmed milk')).not.toBeChecked();
});

test('a short drag does nothing, and a tap still opens the item', async ({ page }) => {
  await quickAdd(page, 'milk');
  await drag(page, 'Semi-skimmed milk', -50);
  await drag(page, 'Semi-skimmed milk', 50);
  await expect(row(page, 'Semi-skimmed milk')).not.toBeChecked();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Details of Semi-skimmed milk' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test("a recipe's ingredient can be left out for the week and put back", async ({ page }) => {
  await addRecipe(page, 'Soup', ['3 onions', '2 tbsp olive oil']);
  await plan(page, 'Soup', 'Monday');
  await page.goto('./#/list');
  await page.getByRole('button', { name: 'Details of Onion' }).click();
  await page.getByRole('button', { name: 'Delete from this list' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(page, /Onion/)).toHaveCount(0);
  await page.locator('summary', { hasText: 'Left out this week' }).click();
  await page.getByRole('button', { name: 'Put back' }).click();
  await expect(row(page, 'Onion, 3 (450 g)')).toBeVisible();
});

test('a real finger can swipe a row and still scroll the page', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Only Chromium lets a test touch the screen. Check on a real iPhone.');
  await quickAdd(page, 'milk', 'butter', 'eggs', 'bread', 'rice', 'sugar', 'bananas', 'carrots', 'tuna', 'passata');
  const finger = await context.newCDPSession(page);
  const swipe = async (name: string, dx: number, dy: number) => {
    await row(page, name).scrollIntoViewIfNeeded();
    const box = (await row(page, name).locator('xpath=ancestor::li').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const at = (n: number) => [{ x: x + (dx * n) / 10, y: y + (dy * n) / 10 }];
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let n = 1; n <= 10; n++) await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(n) });
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await page.evaluate(() => window.scrollTo(0, 0));
  await swipe('Banana', 0, -250);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  await swipe('Banana', -220, 12);
  await expect(row(page, 'Banana')).toHaveCount(0);
  await swipe('Carrot', 220, 12);
  await expect(row(page, 'Carrot')).toBeChecked();
});

test('water can be added, still or sparkling', async ({ page }) => {
  await quickAdd(page, 'water');
  await expect(row(page, 'Water')).toBeVisible();
  await page.getByRole('button', { name: 'Details of Water' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sparkling', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toContainText('Sparkling water');
});

test('says which Coop its prices are from', async ({ page }) => {
  await inItaly(page);
  await quickAdd(page, '500 g spaghetti');
  await page.getByRole('button', { name: 'Details of Spaghetti' }).click();
  const coop = page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Coop' });
  await expect(coop).toContainText('Found online 23 Dec at Unicoop Etruria');
});

test('the shops nearby can be chosen, and one without prices does not stop the comparison', async ({ page }) => {
  await inItaly(page);
  // From the list itself, so nobody has to know where the settings are.
  await page.getByLabel('Store').selectOption('Choose your stores');
  const stores = page.getByRole('region', { name: 'Your stores' });
  await expect(stores).toBeInViewport();
  const line = (name: string) => stores.getByRole('listitem').filter({ has: page.getByRole('checkbox', { name, exact: true }) });
  await expect(line('Unicoop Firenze')).toContainText(/\d\d products have a price/);
  await expect(line('Carrefour Express')).toContainText('No prices yet');
  // Tapped quickly, before the one before is saved.
  const names = ['Unicoop Firenze', 'Carrefour Express', 'Eurospin'];
  for (const name of names) await stores.getByRole('checkbox', { name, exact: true }).click();
  for (const name of names) {
    await expect(stores.getByRole('checkbox', { name, exact: true })).toBeChecked({ checked: name !== 'Eurospin' });
  }
  await fits(page, 'the stores');

  await quickAdd(page, '1 l milk', '125 g mozzarella', 'water');
  await moveAll(page);
  await page.getByLabel('Store').selectOption('Unicoop Firenze');
  await expect(page.getByRole('button', { name: 'Price of Latte parzialmente scremato: €0.97' })).toBeVisible();
  await expect(total(page)).toContainText('€2.24');

  await page.getByRole('link', { name: /items can be compared/ }).click();
  await expect(page.getByText('Totals for the 2 of 3 items')).toBeVisible();
  const express = page.getByRole('listitem').filter({ hasText: 'Buy everything at Carrefour Express' });
  await expect(express).toContainText('Left out, because nothing on your list has a price here yet');
  await express.getByRole('button').click();
  await page.goto('./#/detailed');
  await expect(total(page)).toContainText('€0.00');
});

test('water has a price at Unicoop Firenze', async ({ page }) => {
  await inItaly(page);
  await page.goto('./#/settings');
  await page.getByRole('checkbox', { name: 'Unicoop Firenze', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Unicoop Firenze', exact: true })).toBeChecked();
  await quickAdd(page, 'water');
  await page.getByRole('button', { name: 'Details of Acqua' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Sparkling', exact: true }).click();
  // Still water was offered too, until the kind was chosen.
  await expect(sheet.getByText(/^Still water, 1.5 l/)).toHaveCount(0);
  const firenze = sheet.getByRole('listitem').filter({ hasText: 'Unicoop Firenze' });
  await expect(firenze).toContainText('Sparkling water, 1.5 l bottle');
  await expect(firenze).toContainText('Found online 24 Dec');
  await expect(firenze).toContainText('€0.30');
});
