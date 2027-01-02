import { expect, test, type Page } from '@playwright/test';
import { bothLists, choose, fits, moveAll, pasteReceipt, quickAdd, row, total } from './helpers';

// By itself, the app has one plain list where no prices are kept up to date.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-24T10:00:00')));

const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link');
const ONE = ['List', 'Week', 'Recipes', 'At home'];
const BOTH = ['Quick list', 'Detailed', 'Week', 'Recipes', 'At home'];

test('a first visit shows one plain list, without stores or prices', async ({ page }) => {
  await quickAdd(page, '250 g butter', 'gala apples');
  await expect(page.getByRole('heading', { name: 'Shopping list' })).toBeVisible();
  await expect(menu(page)).toHaveText(ONE);
  await expect(page.getByText(/detailed|store|£/i)).toHaveCount(0);

  await page.getByRole('button', { name: 'Details of Butter' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('You need 250 g')).toBeVisible();
  await expect(sheet.getByText(/detailed|product|store|£|costs/i)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'I have this at home' }).click();
  await expect(row(page, /Butter/)).toHaveCount(0);

  // An old link, or an app left open there.
  for (const gone of ['detailed', 'compare', 'prices']) {
    await page.goto(`./#/${gone}`);
    await expect(page.getByRole('heading', { name: 'Shopping list' })).toBeVisible();
    await expect(menu(page).first()).toHaveAttribute('aria-current', 'page');
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, 'the only list');
});

test('nothing is lost when the detailed list goes and comes back', async ({ page }) => {
  await bothLists(page);
  await quickAdd(page, '250 g butter', 'bananas');
  await page.getByRole('button', { name: 'Details of Butter' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /at Aldi$/ }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(1);

  await page.goto('./#/settings');
  await choose(page, 'Automatic');
  await expect(menu(page)).toHaveText(ONE);
  await page.goto('./#/list');
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await row(page, /Butter/).click();
  await expect(row(page, /Butter/)).toBeChecked();
  await page.reload();
  await expect(row(page, /Butter/)).toBeChecked();

  await bothLists(page);
  await page.goto('./#/detailed');
  await expect(page.getByRole('button', { name: 'Price of Butter: £1.85' })).toBeVisible();
  await expect(row(page, /Butter/)).toBeChecked();
});

test('a saved receipt brings the detailed list, with its prices', async ({ page }) => {
  await quickAdd(page, '1 kg bananas');
  await expect(menu(page)).toHaveText(ONE);
  await pasteReceipt(page, 'TESCO\nBANANAS     1,24\n0,826 kg x 1,50 /kg\nTOTAL     1,24\n24/12/2026');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByRole('heading', { name: 'Spending' })).toBeVisible();
  await expect(menu(page)).toHaveText(BOTH);
  await moveAll(page);
  await expect(total(page)).toContainText('£1.50');
});

test('Italy has it with the weekly prices of Unicoop Firenze, and it can be turned off', async ({ page }) => {
  await page.goto('./#/settings');
  await choose(page, 'Italy');
  await expect(page.getByText('85 products have a price.')).toBeVisible();
  await expect(menu(page)).toHaveText(ONE);
  await page.getByRole('checkbox', { name: 'Unicoop Firenze', exact: true }).click();
  await expect(menu(page)).toHaveText(BOTH);
  await choose(page, 'Never');
  await expect(menu(page)).toHaveText(ONE);
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, 'the settings');
});

test('nothing in Settings moves away from the finger while it loads', async ({ page }) => {
  await page.addInitScript(() => {
    const places: number[] = [];
    const look = () => {
      const choice = document.querySelector('[aria-label="Detailed list"]');
      if (choice) {
        const y = Math.round(choice.getBoundingClientRect().top + window.scrollY);
        if (places.at(-1) !== y) places.push(y);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    Object.assign(window, { places });
  });
  await page.goto('./#/settings');
  await expect(page.getByText(/products have a price/).first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { places: number[] }).places)).toHaveLength(1);
});

test('everyday words go to their section, and any other can be given one', async ({ page }) => {
  await quickAdd(page, 'chicken', 'fruit', 'lemon tea', 'meat', 'plasters', 'vegetables', 'dulse');
  const section = (name: RegExp) => page.locator('section', { has: page.getByRole('heading', { level: 2, name }) });
  await expect(section(/^Fruit and vegetables 2$/)).toContainText(/Fruit.*Vegetables/);
  await expect(section(/^Meat and fish 2$/)).toContainText(/Chicken.*Meat/);
  await expect(section(/^Drinks 1$/)).toContainText('Lemon tea');
  await expect(section(/^Household and toiletries 1$/)).toContainText('Plasters');
  await expect(section(/^Other 1$/)).toContainText('Dulse');

  await row(page, 'Dulse').click();
  await page.getByRole('button', { name: 'Details of Dulse' }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, 'the details with a choice of section');
  await page.getByRole('dialog').getByLabel('Section').selectOption('Fruit and vegetables');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(section(/^Other/)).toHaveCount(0);
  await expect(section(/^Fruit and vegetables 3$/)).toContainText('Dulse');
  await expect(row(page, 'Dulse')).toBeChecked();

  await page.reload();
  await expect(section(/^Fruit and vegetables 3$/)).toContainText('Dulse');
  // A product the app knows has its section already.
  await quickAdd(page, 'butter');
  await page.getByRole('button', { name: 'Details of Butter' }).click();
  await expect(page.getByRole('dialog').getByLabel('Section')).toHaveCount(0);
});
