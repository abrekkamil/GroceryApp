import { describe, expect, it } from 'vitest';
import { PRICE_TEST } from '../src/domain/priceTest';
import { PriceBook } from '../src/domain/pricing';
import { amountBought, buildWeekList, cheapestFor } from '../src/domain/rows';
import type { StatusState } from '../src/domain/types';
import { listFor } from './helpers';

const prices = new PriceBook({ ...PRICE_TEST, choices: [], cards: [], today: '2026-12-24' });
const UK = ['tesco', 'aldi', 'asda', 'morrisons'];
const week = (lines: string[], saved: Record<string, { state: StatusState; amount: number | null }> = {}, storeId = 'tesco') =>
  buildWeekList({
    lines: listFor([{ name: 'Dish', servings: 4, lines }]),
    // Everything is on the detailed list.
    detailed: { get: () => ({ on: true, storeId: null }) },
    statuses: new Map(Object.entries(saved)),
    stock: new Map(),
    prices,
    storeId,
    storeIds: UK,
  });

describe('the week in money', () => {
  it('adds up whole packs and counts what has no price', () => {
    // Tesco: onions 5 x £0.20, spaghetti £0.28, butter 2 x £1.95
    const list = week(['5 onions', '400 g spaghetti', '300 g butter', '200 g rocket']);
    expect(list).toMatchObject({ total: 100 + 28 + 390, left: 518, unpriced: 1 });
  });

  it('takes ticked items off what is left, but not off the total', () => {
    const list = week(['400 g spaghetti', '200 g butter'], { 'spaghetti:g': { state: 'bought', amount: 500 } });
    expect(list).toMatchObject({ total: 28 + 195, left: 195, unpriced: 0 });
  });

  it('leaves cupboard items out until they are needed', () => {
    expect(week(['2 tbsp olive oil'])).toMatchObject({ total: 0, unpriced: 0, shopping: [] });
    const needed = week(['2 tbsp olive oil'], { 'olive-oil:ml': { state: 'to-buy', amount: null } });
    expect(needed).toMatchObject({ total: 775, unpriced: 0 });
  });

  it('charges for the first and second purchase when the plan grew', () => {
    const list = week(['600 g butter'], { 'butter:g': { state: 'bought', amount: 250 } });
    expect(list).toMatchObject({ total: 195 + 390, left: 390 });
  });

  it('compares only the items every store has', () => {
    const { comparison } = week(['400 g spaghetti', '200 g butter', '400 g chickpeas']);
    expect(comparison).toMatchObject({ items: 3, shared: 2, cheapest: [] });
    expect(comparison.stores.find((s) => s.storeId === 'aldi')).toMatchObject({ cost: 28 + 185, missing: ['chickpeas:g'] });
  });

  it('says where one item is cheapest', () => {
    const [mince] = week(['500 g beef mince']).rows;
    expect(cheapestFor(mince!.costs)).toEqual({ cost: 309, storeIds: ['aldi', 'asda'] });
    expect(cheapestFor(week(['200 g rocket']).rows[0]!.costs)).toBeNull();
  });
});

describe('items without an amount', () => {
  it('are compared when the packs are the same size', () => {
    // Four pints of milk everywhere.
    expect(week(['milk']).comparison).toMatchObject({ items: 1, shared: 1, unlike: [], cheapest: ['morrisons'] });
  });

  it('are left out when they are not, because one onion is not a kilo of onions', () => {
    const { comparison, rows } = week(['onions', 'milk']);
    expect(comparison).toMatchObject({ items: 2, shared: 1, unlike: ['onion:none'], cheapest: [] });
    expect(comparison.stores.every((s) => s.missing.length === 0)).toBe(true);
    expect(rows.map((r) => [r.itemKey, r.alike])).toEqual([['onion', false], ['milk', true]]);
  });

  it('are compared once it is known how much', () => {
    expect(week(['1 kg onions']).comparison).toMatchObject({ shared: 1, unlike: [] });
  });
});

describe('offers', () => {
  it('says which stores are on offer, so a low price is not a surprise later', () => {
    const [carrots] = week(['500 g carrots']).rows;
    expect(cheapestFor(carrots!.costs)).toEqual({ cost: 7, storeIds: ['asda'] });
    expect(carrots!.onOffer).toEqual(['asda']);
  });
});

describe('what a tick records as bought', () => {
  const bought = (text: string, storeId = 'tesco', saved = {}) => amountBought(week([text], saved, storeId).rows[0]!);

  it('is whole packs when the pack is known', () => {
    expect(bought('400 g spaghetti')).toBe(500);
    expect(bought('3 eggs')).toBe(10);
  });
  it('is the amount needed when there is no price', () => {
    expect(bought('200 g rocket')).toBe(200);
  });
  it('is unknown for a cupboard item with no pack size', () => {
    expect(bought('1 tsp cumin', 'tesco', { 'cumin:g': { state: 'to-buy', amount: null } })).toBeNull();
    expect(bought('2 tbsp olive oil', 'tesco', { 'olive-oil:ml': { state: 'to-buy', amount: null } })).toBe(1000);
  });
});
