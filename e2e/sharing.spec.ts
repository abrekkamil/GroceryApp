import { expect, test as base, type Page } from '@playwright/test';
import { FakeCloud } from './cloud';
import { bothLists, row } from './helpers';

const test = base.extend<{ phone: () => Promise<Page> }, { cloud: FakeCloud }>({
  // Starting a database takes a while, so the tests that run after each other share one.
  cloud: [
    async ({}, use) => {
      const cloud = await FakeCloud.start();
      await use(cloud);
      await cloud.server.db.close();
    },
    { scope: 'worker' },
  ],
  /** Another phone, with its own storage. */
  phone: async ({ browser, cloud }, use) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
    await use(async () => {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      contexts.push(context);
      await cloud.connect(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});
test.setTimeout(60_000);

let people = 0;
const newEmail = (name: string) => `${name}${++people}@example.com`;

async function account(page: Page, email: string, path = './#/sharing') {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse');
  await page.getByRole('button', { name: 'Make an account' }).click();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
}

async function add(page: Page, ...items: string[]) {
  await page.goto('./#/list');
  for (const item of items) {
    await page.getByLabel('Add an item').fill(item);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
}

const shared = (page: Page) => page.getByRole('link', { name: 'Shared list: Our shopping', exact: true });

/** Ana starts a list with what is on their phone, and Ben joins it from the link. */
async function shareWithBen(phone: () => Promise<Page>, ...items: string[]) {
  const [ana, ben] = await Promise.all([phone(), phone()]);
  await add(ana, ...items);
  await account(ana, newEmail('ana'));
  await ana.getByLabel(/^Your name/).fill('Ana');
  await ana.getByRole('button', { name: 'Start sharing' }).click();
  await expect(shared(ana)).toBeVisible();
  await ana.goto('./#/sharing');
  await ana.getByRole('button', { name: 'Invite someone' }).click();
  const code = (await ana.locator('output.code').textContent())!;

  await account(ben, newEmail('ben'), `./#/join/${code}`);
  await expect(ben.getByLabel('The code you were given')).toHaveValue(code);
  await ben.getByLabel(/^Your name/).fill('Ben');
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(shared(ben)).toBeVisible();
  return { ana, ben, code };
}

test('two phones on different accounts see each other\'s ticks', async ({ phone }) => {
  const { ana, ben } = await shareWithBen(phone, 'milk', '6 eggs');
  await expect(row(ben, 'Eggs, 6')).toBeVisible();
  await expect(ana.getByText('Ben', { exact: true })).toBeVisible();

  await ana.goto('./#/list');
  await row(ben, 'Eggs, 6').click();
  await expect(row(ana, 'Eggs, 6')).toBeChecked();
  await add(ana, '250 g butter');
  await expect(row(ben, 'Butter, 250 g')).toBeVisible();
});

test('ticks made without a signal survive, from both people', async ({ phone, cloud }) => {
  const { ana, ben } = await shareWithBen(phone, 'milk', '6 eggs');
  await expect(row(ben, 'Eggs, 6')).toBeVisible();
  await ana.goto('./#/list');
  await Promise.all([cloud.setOffline(ana, true), cloud.setOffline(ben, true)]);

  await row(ana, /milk/).click();
  await row(ben, 'Eggs, 6').click();
  await expect(row(ben, 'Eggs, 6')).toBeChecked();
  await expect(row(ben, /milk/)).not.toBeChecked();
  await expect(ben.getByRole('link', { name: 'Shared list: Our shopping, 1 waiting for a signal' })).toBeVisible();

  await Promise.all([cloud.setOffline(ana, false), cloud.setOffline(ben, false)]);
  for (const page of [ana, ben]) {
    await expect(row(page, 'Eggs, 6')).toBeChecked();
    await expect(row(page, /milk/)).toBeChecked();
    await expect(shared(page)).toBeVisible();
  }
});

test('a third account cannot read the list or use the same code', async ({ phone }) => {
  const { code } = await shareWithBen(phone, 'milk');
  const cy = await phone();
  await account(cy, newEmail('cy'), `./#/join/${code}`);
  await expect(cy.getByRole('heading', { name: 'Your lists' })).toBeHidden();
  await cy.getByLabel(/^Your name/).fill('Cy');
  await cy.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(cy.getByRole('alert')).toContainText('This code does not work');
  await cy.goto('./#/list');
  await expect(row(cy, /milk/)).toHaveCount(0);
});

test('joining keeps what was on the phone, and leaving brings it back', async ({ phone }) => {
  const ben = await phone();
  await add(ben, '6 lemons');
  let first = true;
  const { ana } = await shareWithBen(async () => {
    // The second phone asked for is Ben's own, which has something on it.
    if (first) return (first = false), phone();
    return ben;
  }, 'milk');
  await expect(row(ben, /milk/)).toBeVisible();
  await expect(row(ben, 'Lemon, 6')).toHaveCount(0);

  await ben.goto('./#/sharing');
  await ben.getByRole('button', { name: 'Leave this list' }).click();
  await ben.getByLabel('Keep a copy on this phone').uncheck();
  await ben.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(ben.getByRole('link', { name: 'Share this list' })).toBeVisible();
  await expect(row(ben, 'Lemon, 6')).toBeVisible();
  await expect(row(ben, /milk/)).toHaveCount(0);
  await expect(ana.getByText('Ben', { exact: true })).toBeHidden({ timeout: 10_000 });
});

test('someone who is removed is told, and gets their own list back', async ({ phone }) => {
  const { ana, ben } = await shareWithBen(phone, 'milk');
  await expect(row(ben, /milk/)).toBeVisible();
  ana.on('dialog', (d) => void d.accept());
  await ana.getByRole('button', { name: 'Hide the code' }).click();
  await ana.getByRole('button', { name: 'Remove Ben' }).click();
  await expect(ana.getByRole('button', { name: 'Remove Ben' })).toBeHidden();

  await add(ben, '6 eggs');
  await ben.getByRole('link', { name: /needs your attention/ }).click();
  await ben.getByRole('button', { name: 'Back to my own list' }).click();
  await expect(ben.getByRole('link', { name: 'Share this list' })).toBeVisible();
  await expect(row(ben, /milk/)).toHaveCount(0);
  await ana.goto('./#/list');
  await expect(row(ana, /[Ee]ggs/)).toHaveCount(0);
});

test('signing out takes the shared list off the phone, and signing in brings it back', async ({ phone }) => {
  const ana = await phone();
  await add(ana, 'milk');
  const email = newEmail('ana');
  await account(ana, email);
  await ana.getByLabel(/^Your name/).fill('Ana');
  await ana.getByRole('button', { name: 'Start sharing' }).click();
  await expect(shared(ana)).toBeVisible();
  await add(ana, '6 eggs');
  await ana.goto('./#/sharing');
  await expect(ana.getByText('Everything is shared.')).toBeVisible();
  ana.on('dialog', (d) => void d.accept());
  await ana.getByRole('button', { name: 'Sign out' }).click();
  await expect(ana.getByRole('link', { name: 'Share this list' })).toBeVisible();
  await expect(row(ana, /milk/)).toBeVisible();
  await expect(row(ana, /[Ee]ggs/)).toHaveCount(0);
  expect(await ana.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toEqual(['shopping-list']);

  await ana.goto('./#/sharing');
  await ana.getByRole('radio', { name: 'Sign in' }).check();
  await ana.getByLabel('Email').fill(email);
  await ana.getByLabel('Password').fill('wrong password');
  await ana.getByRole('button', { name: 'Sign in' }).click();
  await expect(ana.getByRole('alert')).toContainText('The email or the password is not right.');
  await ana.getByLabel('Password').fill('correct horse');
  await ana.getByRole('button', { name: 'Sign in' }).click();
  await ana.getByRole('button', { name: /^Our shopping/ }).click();
  await expect(row(ana, /[Ee]ggs/)).toBeVisible();
});

const switcher = (page: Page, list: string) => page.getByRole('button', { name: `List: ${list}. Change list` });
async function change(page: Page, from: string, to: string) {
  await switcher(page, from).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${to}`) }).click();
  await expect(switcher(page, to)).toBeVisible();
}

test('one account can have several lists, each with its own items and people', async ({ phone, cloud }) => {
  const { ana, ben } = await shareWithBen(phone, 'milk');
  // A new list starts with the settings of the one that is open.
  await bothLists(ana);
  await ana.goto('./#/sharing');
  await ana.getByRole('button', { name: 'New list' }).click();
  await ana.getByLabel('Its name').fill('Party');
  // The server knows their name from the first list.
  await expect(ana.getByLabel(/^Your name/)).toBeHidden();
  await ana.getByRole('button', { name: 'Make the list' }).click();
  await expect(switcher(ana, 'Party')).toBeVisible();
  await expect(row(ana, /milk/)).toHaveCount(0);
  await add(ana, 'crisps');

  await change(ana, 'Party', 'Our shopping');
  await expect(row(ana, /milk/)).toBeVisible();
  await expect(row(ana, /[Cc]risps/)).toHaveCount(0);
  await row(ana, /milk/).click();
  await expect(row(ben, /milk/)).toBeChecked();
  await expect(row(ben, /[Cc]risps/)).toHaveCount(0);

  // Ben is in one of them, and does not hear about the other.
  await switcher(ben, 'Our shopping').click();
  await expect(ben.getByRole('dialog').getByRole('button', { name: /^Our shopping/ })).toContainText('With Ana');
  await expect(ben.getByRole('dialog').getByRole('button', { name: /^Party/ })).toHaveCount(0);

  // Both are on the phone, so changing works in a shop without a signal, on the screen that is open.
  await ana.getByRole('link', { name: 'Detailed', exact: true }).click();
  cloud.cutOff(ana);
  await change(ana, 'Our shopping', 'Party');
  await expect(ana.getByRole('heading', { name: 'Detailed list' })).toBeVisible();
  await ana.getByRole('link', { name: 'Quick list', exact: true }).click();
  await expect(row(ana, /[Cc]risps/)).toBeVisible();
});

test('all the lists of an account come to a new phone, and leave when signing out', async ({ phone }) => {
  const [ana, other] = await Promise.all([phone(), phone()]);
  const email = newEmail('ana');
  await account(ana, email);
  await ana.getByLabel(/^Your name/).fill('Ana');
  await ana.getByRole('button', { name: 'Start sharing' }).click();
  await expect(shared(ana)).toBeVisible();
  await add(ana, 'milk');
  await ana.goto('./#/sharing');
  await expect(ana.getByText('Everything is shared.')).toBeVisible();
  await ana.getByRole('button', { name: 'New list' }).click();
  await ana.getByLabel('Its name').fill('Party');
  await ana.getByRole('button', { name: 'Make the list' }).click();
  await expect(switcher(ana, 'Party')).toBeVisible();

  await other.goto('./#/sharing');
  await other.getByRole('radio', { name: 'Sign in' }).check();
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Password').fill('correct horse');
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByRole('button', { name: /^Party/ })).toBeVisible();
  await other.getByRole('button', { name: /^Our shopping/ }).click();
  await expect(row(other, /milk/)).toBeVisible();
  await change(other, 'Our shopping', 'Party');

  await other.goto('./#/sharing');
  await expect(other.getByText('Everything is shared.')).toBeVisible();
  other.on('dialog', (d) => void d.accept());
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(other.getByRole('link', { name: 'Share this list' })).toBeVisible();
  await expect(other.getByRole('button', { name: /Change list/ })).toHaveCount(0);
  expect(await other.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toEqual(['shopping-list']);
});
