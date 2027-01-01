import { ingredientById } from './ingredients';
import type { Price, Product } from './pricing';
import type { Unit } from './types';

/**
 * The prices found in the owner's test on 23 December 2026 (section 2 of the
 * brief). They stand in for online look-ups until Stage 4 and follow the same
 * rules, so they stop being used after 14 days. Nothing was checked on a shelf.
 */
const TEST_DAY = '2026-12-23';

interface Found {
  /** Price in pounds or euros. */
  price: number;
  size: number;
  /** How the pack is described. */
  pack: string;
  brand?: boolean;
  loose?: boolean;
  offer?: { price: number; until: string | null };
  /** The only price found was itself an offer. */
  offerOnly?: { until: string | null };
  /** Pages did not agree on the price. The highest is used. */
  unsure?: boolean;
}

const found = (price: number, size: number, pack: string, more: Partial<Found> = {}): Found => ({
  price, size, pack, ...more,
});
const brand = { brand: true };
const flyer = { offerOnly: { until: '2026-12-24' } };

type Row = [itemKey: string, name: string, unit: Unit, at: Record<string, Found>];

const FOUND: Row[] = [
  // UK
  ['milk', 'Semi-skimmed milk', 'ml', {
    tesco: found(1.75, 2272, '4 pints'), aldi: found(1.75, 2272, '4 pints'),
    asda: found(1.75, 2272, '4 pints'), morrisons: found(1.65, 2272, '4 pints') }],
  ['egg', 'Eggs', 'piece', {
    tesco: found(1.9, 10, '10'), aldi: found(2.49, 12, '12'), asda: found(2.95, 12, '12'), morrisons: found(2.95, 12, '12') }],
  ['butter', 'Butter', 'g', {
    tesco: found(1.95, 250, '250 g'), aldi: found(1.85, 250, '250 g'),
    asda: found(1.95, 250, '250 g'), morrisons: found(1.85, 250, '250 g') }],
  ['spaghetti', 'Spaghetti', 'g', {
    tesco: found(0.28, 500, '500 g'), aldi: found(0.28, 500, '500 g'),
    asda: found(0.28, 500, '500 g'), morrisons: found(0.28, 500, '500 g') }],
  ['rice', 'Long grain rice', 'g', {
    tesco: found(0.52, 1000, '1 kg'), aldi: found(0.52, 1000, '1 kg'),
    asda: found(0.52, 1000, '1 kg'), morrisons: found(0.52, 1000, '1 kg') }],
  ['plain-flour', 'Plain flour', 'g', {
    tesco: found(0.7, 1500, '1.5 kg'), aldi: found(0.7, 1500, '1.5 kg'),
    asda: found(0.7, 1500, '1.5 kg'), morrisons: found(0.7, 1500, '1.5 kg') }],
  ['sugar', 'Granulated sugar', 'g', {
    tesco: found(1.09, 1000, '1 kg'), aldi: found(1.09, 1000, '1 kg'),
    asda: found(1.09, 1000, '1 kg', brand), morrisons: found(1.09, 1000, '1 kg', brand) }],
  ['chopped-tomatoes', 'Chopped tomatoes', 'g', {
    tesco: found(0.43, 400, '400 g'), aldi: found(0.43, 400, '400 g'),
    asda: found(0.43, 400, '400 g'), morrisons: found(0.43, 400, '400 g') }],
  ['olive-oil', 'Extra virgin olive oil', 'ml', {
    tesco: found(7.75, 1000, '1 l'), aldi: found(5.99, 1000, '1 l'), asda: found(7.5, 1000, '1 l'),
    morrisons: found(7, 750, '750 ml', { brand: true, offerOnly: { until: null } }) }],
  ['chicken-breast', 'Chicken breast', 'g', {
    tesco: found(12.85, 2000, '2 kg'), aldi: found(2.29, 300, '300 g'),
    asda: found(7, 1000, '1 kg'), morrisons: found(6.99, 1000, '1 kg') }],
  ['beef-mince', 'Beef mince', 'g', {
    tesco: found(3.5, 500, '500 g'), aldi: found(3.09, 500, '500 g'),
    asda: found(3.09, 500, '500 g'), morrisons: found(3.3, 500, '500 g') }],
  ['tuna', 'Tuna chunks', 'g', {
    tesco: found(0.8, 145, '145 g'), aldi: found(0.59, 145, '145 g'),
    asda: found(0.59, 145, '145 g'), morrisons: found(0.8, 145, '145 g') }],
  ['potato', 'Potatoes', 'g', {
    tesco: found(1.39, 2000, '2 kg'), aldi: found(1.99, 2500, '2.5 kg'),
    asda: found(1.32, 2000, '2 kg'), morrisons: found(1.65, 2500, '2.5 kg') }],
  // Tesco's onions are sold singly: 150 g is the usual weight in the ingredient list.
  ['onion', 'Brown onions', 'g', {
    tesco: found(0.2, 150, 'each'), aldi: found(0.95, 1000, '1 kg'),
    asda: found(0.98, 1000, '1 kg'), morrisons: found(0.95, 1000, '1 kg') }],
  ['carrot', 'Carrots', 'g', {
    tesco: found(0.79, 1500, '1.5 kg'), aldi: found(0.79, 1500, '1.5 kg'),
    asda: found(0.69, 1000, '1 kg', { offer: { price: 0.07, until: null } }), morrisons: found(0.69, 1000, '1 kg') }],
  ['banana', 'Bananas', 'g', {
    tesco: found(0.95, 0, 'per kg', { loose: true }), aldi: found(0.78, 600, '5'),
    asda: found(0.94, 720, '6'), morrisons: found(0.78, 600, '5', brand) }],
  ['bread', 'White sliced bread', 'g', {
    tesco: found(0.55, 800, '800 g'), aldi: found(0.79, 800, '800 g'),
    asda: found(0.79, 800, '800 g'), morrisons: found(0.79, 800, '800 g') }],
  ['mozzarella', 'Mozzarella', 'g', {
    tesco: found(1.95, 125, '125 g', brand), aldi: found(0.55, 125, '125 g'),
    asda: found(1.94, 125, '125 g', brand), morrisons: found(0.55, 125, '125 g') }],
  ['yogurt', 'Natural yogurt', 'g', {
    tesco: found(0.55, 500, '500 g'), aldi: found(0.55, 500, '500 g'),
    asda: found(1.15, 500, '500 g'), morrisons: found(0.55, 500, '500 g') }],
  ['chickpeas', 'Chickpeas', 'g', {
    tesco: found(0.45, 400, '400 g'), asda: found(0.41, 400, '400 g'), morrisons: found(0.37, 400, '400 g') }],

  // Italy. Coop prices are from Unicoop Etruria's online shops. Eurospin's are
  // from the national flyer of 10 to 24 December.
  ['milk', 'Semi-skimmed milk', 'ml', {
    coop: found(1.53, 1000, '1 l, fresh'), conad: found(0.89, 1000, '1 l, UHT'),
    eurospin: found(4.69, 6000, '6 x 1 l, UHT', flyer) }],
  ['egg', 'Eggs', 'piece', { coop: found(1.99, 6, '6'), conad: found(1.79, 6, '6') }],
  ['butter', 'Butter', 'g', { coop: found(2.95, 250, '250 g'), eurospin: found(2.49, 500, '500 g', flyer) }],
  ['spaghetti', 'Spaghetti or pasta', 'g', {
    coop: found(0.99, 500, '500 g', brand), conad: found(0.59, 500, '500 g'), eurospin: found(0.75, 500, '500 g', flyer) }],
  ['rice', 'Rice', 'g', {
    coop: found(1.99, 1000, '1 kg'), conad: found(1.89, 1000, '1 kg'), eurospin: found(2.19, 1000, '1 kg', flyer) }],
  ['plain-flour', 'Flour 00', 'g', {
    coop: found(0.99, 1000, '1 kg', brand), conad: found(0.65, 1000, '1 kg'), eurospin: found(0.69, 1000, '1 kg', flyer) }],
  ['sugar', 'Sugar', 'g', { coop: found(1.95, 1000, '1 kg', brand), conad: found(0.99, 1000, '1 kg') }],
  ['passata', 'Passata', 'g', {
    coop: found(0.99, 700, '700 g'), conad: found(0.85, 700, '700 g'), eurospin: found(0.69, 700, '700 g', flyer) }],
  ['olive-oil', 'Extra virgin olive oil', 'ml', {
    coop: found(6.49, 1000, '1 l'), eurospin: found(4.49, 1000, '1 l', flyer) }],
  ['chicken-breast', 'Chicken breast', 'g', { coop: found(5.45, 500, '500 g'), conad: found(3.7, 400, '400 g') }],
  ['beef-mince', 'Beef mince', 'g', { coop: found(5.81, 450, '450 g') }],
  ['tuna', 'Tinned tuna', 'g', {
    coop: found(4.99, 320, '4 x 80 g', brand), conad: found(2.49, 240, '3 x 80 g'), eurospin: found(1.99, 180, '3 x 60 g', flyer) }],
  ['potato', 'Potatoes', 'g', { coop: found(1.55, 1050, '1.05 kg'), eurospin: found(2.76, 4000, '4 kg', flyer) }],
  ['onion', 'Onions', 'g', { coop: found(1.48, 1000, '1 kg') }],
  ['carrot', 'Carrots', 'g', { coop: found(1.18, 750, '750 g') }],
  ['banana', 'Bananas, organic', 'g', { coop: found(2.38, 800, '800 g') }],
  ['bread', 'Bread', 'g', { coop: found(1.11, 400, '400 g'), conad: found(1.09, 400, '400 g') }],
  ['mozzarella', 'Mozzarella', 'g', { coop: found(1.18, 125, '125 g'), conad: found(1.09, 125, '125 g') }],
  ['yogurt', 'Plain yogurt', 'g', { coop: found(1.36, 500, '500 g') }],
  ['chickpeas', 'Tinned chickpeas', 'g', { coop: found(0.49, 400, '400 g'), conad: found(0.89, 360, '360 g') }],
];

/**
 * Apples, which the test did not have, found the same way a day later. Each
 * store sells several kinds. Those at Morrisons were on its own pages that day.
 * Tesco and Asda refuse automated visits, so theirs come from web search only.
 */
const unsure = { unsure: true };
const APPLES: Row[] = [
  ['apple-gala', 'Gala apples', 'piece', {
    tesco: found(1.8, 5, '5', unsure), aldi: found(1.59, 6, '6'), asda: found(1.75, 6, '6', unsure), morrisons: found(1.9, 6, '6') }],
  ['apple-pink-lady', 'Pink Lady apples', 'piece', {
    tesco: found(2.95, 5, '5', unsure), aldi: found(2.85, 6, '6'), asda: found(2.97, 6, '6', unsure), morrisons: found(2.97, 6, '6') }],
  ['apple-granny-smith', 'Granny Smith apples', 'piece', {
    tesco: found(1.9, 5, '5', unsure), aldi: found(1.59, 6, '6'), asda: found(1.75, 6, '6', unsure), morrisons: found(1.9, 6, '6') }],
  ['apple-braeburn', 'Braeburn apples', 'piece', { tesco: found(1.9, 5, '5', unsure), morrisons: found(1.9, 6, '6') }],
  ['apple-golden', 'Golden Delicious apples', 'piece', { morrisons: found(1.9, 6, '6') }],
];

const products: Product[] = [];
const prices: Price[] = [];

const dated = (rows: Row[], seenOn: string) => rows.map((row) => ({ row, seenOn }));
for (const { row, seenOn } of [...dated(FOUND, TEST_DAY), ...dated(APPLES, '2026-12-24')]) {
  const [itemKey, name, packUnit, at] = row;
  const { base, count } = ingredientById.get(itemKey)!;
  for (const [storeId, f] of Object.entries(at)) {
    const id = `test-${storeId}-${itemKey}`;
    products.push({
      id, storeId, itemKey, packUnit,
      name: `${name}, ${f.pack}`,
      ownBrand: !f.brand,
      packSize: f.loose ? null : f.size,
      loose: f.loose ?? false,
      ...(packUnit === 'piece' && base === 'g' && count ? { gPerPiece: count.g } : {}),
      updatedAt: 0,
      deletedAt: null,
    });
    const add = (amount: number, type: Price['type'], validTo: string | null) =>
      prices.push({
        id: `${id}-${type}`, productId: id, pence: Math.round(amount * 100),
        type, source: 'online', once: true, seenOn, validTo, createdAt: 0,
        ...(f.unsure ? { unsure: true } : {}),
      });
    if (f.offerOnly) add(f.price, 'offer', f.offerOnly.until);
    else add(f.price, 'normal', null);
    if (f.offer) add(f.offer.price, 'offer', f.offer.until);
  }
}

export const PRICE_TEST = { products, prices };
