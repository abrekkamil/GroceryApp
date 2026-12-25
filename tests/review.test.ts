import { describe, expect, it } from 'vitest';
import { difference, joinRows } from '../src/domain/receipt';
import { addLine, changeItem, pricesToSave, review as start, trusted, type Review } from '../src/domain/review';
import { ingredientsById, matcher } from './helpers';

const TODAY = '2026-12-24';
const rows = (text: string) => text.split('\n').map((t) => ({ text: t }));
const review = (text: string): Review =>
  start(rows(text), { id: 'r1', country: 'IT', today: TODAY, matcher, byId: ingredientsById, learned: new Map() });
const count = (r: Review) => pricesToSave(r, ingredientsById);

describe('approving prices', () => {
  it('saves none when the items do not add up, until the user has checked them', () => {
    const r = review('COOP\nPASSATA 700G     2,19\nTOTALE     2,79');
    expect(difference(r)).toBe(60);
    expect(trusted(r)).toBe(false);
    expect(count(r)).toBe(0);
    expect(count({ ...r, checked: true })).toBe(1);
  });

  it('is as careful when the total was not found', () => {
    const r = review('COOP\nPASSATA 700G     2,79');
    expect(count(r)).toBe(0);
    expect(count({ ...r, total: 279 })).toBe(1);
  });

  it('trusts the rest once a correction makes the sum right', () => {
    const r = review('COOP\nPASSATA 700G     2,19\nBURRO 250G     4%     199\nTOTALE     4,78');
    expect(r.items.map((i) => i.save)).toEqual([true, false]);
    const fixed = changeItem(r, 0, { pence: 279 }, ingredientsById);
    expect(fixed.items.map((i) => [i.doubt, i.save])).toEqual([[false, true], [false, true]]);
    expect(count(fixed)).toBe(2);
  });

  it('takes a corrected price as certain', () => {
    const r = review('COOP\nPASSATA 700G     4%     219\nTOTALE     9,99');
    expect(r.items[0]!.doubt).toBe(true);
    expect(changeItem(r, 0, { pence: 279 }, ingredientsById).items[0]).toMatchObject({ pence: 279, doubt: false, save: true });
  });

  it('does not offer a price without a size, as it is not known what it buys', () => {
    const r = review('COOP\nBANANE     1,24\nTOTALE     1,24');
    expect(r.items[0]).toMatchObject({ ingredientId: 'banana', save: false });
    const sized = changeItem(r, 0, { pack: { amount: 1, unit: 'kg' } }, ingredientsById);
    expect(sized.items[0]!.save).toBe(true);
    expect(changeItem(r, 0, { save: true }, ingredientsById).items[0]!.save).toBe(true);
  });

  it('saves a price once the user says which product it is', () => {
    const r = review('COOP\nPASSATA MUTTI 700G     1,59\nTOTALE     1,59');
    expect(count(r)).toBe(0);
    const named = changeItem(r, 0, { ingredientId: 'passata' }, ingredientsById);
    expect(named.items[0]).toMatchObject({ ingredientId: 'passata', save: true });
    expect(count(named)).toBe(1);
    // Turning it off again stays off.
    expect(count(changeItem(named, 0, { save: false }, ingredientsById))).toBe(0);
  });

  it('saves none from a shop the app does not know', () => {
    expect(count(review('ALIMENTARI ROSSI\nPASSATA 700G     1,59\nTOTALE     1,59'))).toBe(0);
  });

  it('can add a line the reader missed, and drop one that is not an item', () => {
    const r = addLine(review('COOP\nPASSATA 700G     1,59\nTOTALE     3,59'));
    expect(r.items).toHaveLength(2);
    const added = changeItem(r, 1, { text: 'Pane', pence: 200 }, ingredientsById);
    expect(difference(added)).toBe(0);
    expect(difference({ ...added, items: added.items.slice(0, 1) })).toBe(200);
  });
});

describe('a long receipt in two photos', () => {
  const join = (a: string, b: string) => joinRows(rows(a), rows(b)).map((r) => r.text);

  it('joins them without repeating the lines that are in both', () => {
    expect(join('COOP\nPANE     1,30\nMELE     2,00', 'PANE     1,30\nMELE     2,00\nTOTALE     3,30')).toEqual([
      'COOP', 'PANE     1,30', 'MELE     2,00', 'TOTALE     3,30',
    ]);
  });

  it('allows for a small reading mistake in the repeated lines', () => {
    expect(join('PASSATA MUTTI     1,30\nMELE GOLDEN     2,00', 'PASSATA MUTT1   1,30\nMELE G0LDEN   2,00\nPERE   1,00')).toHaveLength(3);
  });

  it('keeps everything when nothing is repeated', () => {
    expect(join('PANE     1,30', 'MELE     2,00\nTOTALE     3,30')).toHaveLength(3);
  });
});
