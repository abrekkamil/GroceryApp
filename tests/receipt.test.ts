import { describe, expect, it } from 'vitest';
import { difference, nameOnReceipt, parseReceipt, pricesOn, type ReceiptItem } from '../src/domain/receipt';
import { ingredientsById, matcher } from './helpers';

const TODAY = '2026-12-24';
const read = (text: string) => parseReceipt(text.split('\n').map((t) => ({ text: t })), TODAY);
const short = (items: ReceiptItem[]) => items.map((i) => [i.text, i.pence]);

const COOP = `          UNICOOP FIRENZE S.C.
      VIA ROMA 1 - 00100 ROMA
            P.IVA 00407780485
          DOCUMENTO COMMERCIALE
         di vendita o prestazione
DESCRIZIONE        IVA           Prezzo(€)
LATTE INTERO COOP 1L   4%             1,45
BANANE                 4%             1,24
   0,826 kg x 1,50 €/kg
PASSATA MUTTI 700G     4%             3,18
   2 x 1,59
UOVA FRESCHE X6        10%            1,99
PARMIGIANO REGG. 300G  4%             6,90
SCONTO SOCI                          -1,40
CARTA IGIENICA X8      22%            3,49
SHOPPER BIO            22%            0,10
SUBTOTALE                            16,95
TOTALE COMPLESSIVO                   16,95
di cui IVA                            1,98
Pagamento elettronico                16,95
Importo pagato                       16,95
             24-12-2026 10:32
          DOCUMENTO N. 0412-0087`;

const TESCO = `TESCO
Extra
VAT NO: 220 4302 31
SEMI SKIMMED MILK 2.27L             £1.75
BANANAS LOOSE
0.750 kg @ £0.95/kg                 £0.71
CHOPPED TOMATOES 400G
4 @ £0.47                           £1.88
CATHEDRAL CITY CHEDDAR              £4.25
Cc £3.00                           -£1.25
Sub-total                           £8.59
Clubcard savings                   -£1.25
TOTAL                               £7.34
VISA                                £7.34
24/12/2026 17:05`;

const EUROSPIN = `EUROSPIN TIRRENICA SPA
DOCUMENTO COMMERCIALE
PASTA PENNE RIG. 500G               0,69 A
TONNO OLIO OLIVA 3X80G              2,79 B
ACQUA NATURALE 6X1,5L               1,14 C
TOTALE  EURO                        4,62
CONTANTI                           20,00
RESTO                              15,38
23/12/26 18:44   N.RO 113`;

describe('reading a receipt', () => {
  it('finds the shop, the day, the total and every item', () => {
    const r = read(COOP);
    expect(r).toMatchObject({ storeId: 'unicoop-firenze', country: 'IT', date: '2026-12-24', total: 1695 });
    expect(short(r.items)).toEqual([
      ['LATTE INTERO COOP 1L', 145], ['BANANE', 124], ['PASSATA MUTTI 700G', 318], ['UOVA FRESCHE X6', 199],
      ['PARMIGIANO REGG. 300G', 690], ['CARTA IGIENICA X8', 349], ['SHOPPER BIO', 10],
    ]);
    expect(difference(r)).toBe(0);
    expect(r.items.some((i) => i.doubt)).toBe(false);
  });

  it('reads British receipts, where the amount comes before the price', () => {
    const r = read(TESCO);
    expect(r).toMatchObject({ storeId: 'tesco', country: 'UK', date: '2026-12-24', total: 734 });
    expect(short(r.items)).toEqual([
      ['SEMI SKIMMED MILK 2.27L', 175], ['BANANAS LOOSE', 71], ['CHOPPED TOMATOES 400G', 188], ['CATHEDRAL CITY CHEDDAR', 425],
    ]);
    // The savings at the end repeat the card price above. They are not taken off twice.
    expect(difference(r)).toBe(0);
  });

  it('copes with tax letters after the price, and does not take cash or change for the total', () => {
    const r = read(EUROSPIN);
    expect(r).toMatchObject({ storeId: 'eurospin', date: '2026-12-23', total: 462 });
    expect(r.items.map((i) => i.pence)).toEqual([69, 279, 114]);
  });

  it('knows weights and counts', () => {
    const [, bananas, passata] = read(COOP).items;
    expect(bananas).toMatchObject({ weight: { grams: 826, perKg: 150 }, count: 1 });
    expect(passata).toMatchObject({ weight: null, count: 2 });
    const [, loose, tins] = read(TESCO).items;
    expect(loose).toMatchObject({ weight: { grams: 750, perKg: 95 } });
    expect(tins).toMatchObject({ count: 4 });
  });

  it('puts a discount with the item above it, and knows card prices', () => {
    expect(read(COOP).items[4]).toMatchObject({ pence: 690, discount: 140, card: true });
    expect(read(TESCO).items[3]).toMatchObject({ pence: 425, discount: 125, card: true });
    expect(read('MELE   2,00\nSCONTO 20%   -0,40\nTOTALE   1,60').items[0]).toMatchObject({ discount: 40, card: false });
    expect(read('MELE   2,00\nSCONTO   0,40-\nTOTALE   1,60').items[0]).toMatchObject({ discount: 40 });
  });

  it('takes a discount on the whole shop off the sum', () => {
    const r = read('MELE   2,00\nPERE   3,00\nSUBTOTALE   5,00\nBUONO SCONTO   -1,00\nTOTALE   4,00');
    expect(r.items.map((i) => i.discount)).toEqual([0, 0]);
    expect(r.discount).toBe(100);
    expect(difference(r)).toBe(0);
  });

  it('reads the pack size from the name', () => {
    const pack = (name: string) => read(`${name}     1,00`).items[0]!.pack;
    expect(pack('PASTA 500G')).toEqual({ amount: 500, unit: 'g' });
    expect(pack('RISO KG.1')).toEqual({ amount: 1, unit: 'kg' });
    expect(pack('ACQUA NATURALE 6X1,5L')).toEqual({ amount: 9, unit: 'l' });
    expect(pack('TONNO GR 80X3')).toEqual({ amount: 240, unit: 'g' });
    expect(pack('UOVA X6')).toEqual({ amount: 6, unit: 'piece' });
    expect(pack('BANANE')).toBeNull();
  });

  it('reads a name with its price on the next line, as copied from a photo on an iPhone', () => {
    const r = read('CONAD CITY\nMELE GOLDEN\n2,10\nPANE\n1,30\nTOTALE\n3,40');
    expect(short(r.items)).toEqual([['MELE GOLDEN', 210], ['PANE', 130]]);
    expect(r.total).toBe(340);
  });

  it('names a shop that has no prices in the app, and leaves an unknown one empty', () => {
    expect(read("SAINSBURY'S\nBREAD   1.30\nTOTAL   1.30")).toMatchObject({ storeId: null, shop: "Sainsbury's" });
    expect(read('ALIMENTARI DA GINO\nPANE   1,30\nTOTALE   1,30')).toMatchObject({ storeId: null, shop: '' });
    // Own-brand names on the items do not decide the shop.
    expect(read('CARREFOUR EXPRESS\nLATTE COOP   1,30\nTOTALE   1,30').storeId).toBe('carrefour-express');
  });

  it('does not use a day that has not come yet, or one from long ago', () => {
    expect(read('PANE   1,30\n25/12/2026').date).toBeNull();
    expect(read('PANE   1,30\n25/12/2019').date).toBeNull();
    expect(read('PANE   1,30\n24 DEC 2026').date).toBe('2026-12-24');
  });

  it('finds nothing in text that is not a receipt', () => {
    expect(read('Hello\nThis is a letter from 1999').items).toEqual([]);
    expect(read('').items).toEqual([]);
  });
});

describe('numbers that were not read clearly', () => {
  it('marks a price without its comma instead of trusting it', () => {
    const [passata] = read('PASSATA MUTTI 700G     4%             318\nTOTALE    9,99').items;
    expect(passata).toMatchObject({ pence: 318, doubt: true });
  });

  it('keeps an item whose price cannot be read, without a price', () => {
    const r = read('LATTE     1,45\nPASSATA MUTTI 700G     4%            3#\nTOTALE    4,63');
    expect(r.items[1]).toMatchObject({ text: 'PASSATA MUTTI 700G', pence: null, doubt: true });
    expect(difference(r)).toBe(318);
  });

  it('is sure again when the count times the price gives the same', () => {
    const [passata] = read('PASSATA MUTTI 700G     4%             318\n2 x 1,59\nTOTALE    9,99').items;
    expect(passata).toMatchObject({ pence: 318, count: 2, doubt: false });
  });

  it('marks a price when two readings differ', () => {
    const rows = [
      { text: 'CHICKEN BREAST 650G     £2.69', again: ['£4.69'] },
      { text: 'BUTTER 250G     £1.95', again: ['£1.95'] },
      { text: 'TOTAL     £9.99', again: ['£9.99'] },
    ];
    const r = parseReceipt(rows, TODAY);
    expect(r.items.map((i) => i.doubt)).toEqual([true, false]);
    expect(r.items[0]!.options).toEqual([269, 469]);
  });

  it('settles it when only one of the readings makes the total', () => {
    const rows = [
      { text: 'CHICKEN BREAST 650G     £2.69', again: ['£4.69'] },
      { text: 'BUTTER 250G     £1.95', again: ['£1.95'] },
      { text: 'TOTAL     £6.84', again: ['£6.64'] },
    ];
    const r = parseReceipt(rows, TODAY);
    expect(r).toMatchObject({ total: 664 });
    expect(r.items[0]).toMatchObject({ pence: 469, doubt: false });
    expect(difference(r)).toBe(0);
  });

  it('does not settle it when more than one reading would fit', () => {
    const rows = [
      { text: 'PANE     1,00', again: ['2,00'] },
      { text: 'MELE     1,00', again: ['2,00'] },
      { text: 'TOTALE     3,00' },
    ];
    expect(parseReceipt(rows, TODAY).items.every((i) => i.doubt)).toBe(true);
  });

  it('says how much is missing when a line was lost', () => {
    expect(difference(read('LATTE   1,45\nTOTALE   3,45'))).toBe(200);
    expect(difference(read('LATTE   1,45'))).toBeNull();
  });
});

describe('which product a receipt means', () => {
  const name = (text: string, learned = new Map<string, string>()) => {
    const r = nameOnReceipt(text, matcher, learned);
    return [r.ingredientId, r.suggestionId];
  };

  it('knows plain names, with sizes and the shop’s own brand left out', () => {
    expect(name('BANANE')[0]).toBe('banana');
    expect(name('LATTE INTERO COOP 1L')[0]).toBe('whole-milk');
    expect(name('UOVA FRESCHE X6')[0]).toBe('egg');
    expect(name('BUTTER 250G')[0]).toBe('butter');
    expect(name('BANANAS LOOSE')[0]).toBe('banana');
  });

  it('only suggests when a brand or a shortened word is involved', () => {
    expect(name('PASSATA MUTTI 700G')).toEqual([null, 'passata']);
    expect(name('MOZZ. SANTA LUCIA 125G')).toEqual([null, 'mozzarella']);
    expect(name('PARMIGIANO REGG. 300G')).toEqual([null, 'parmesan']);
    expect(name('SHOPPER BIO')).toEqual([null, null]);
  });

  it('remembers what the user said, whatever the pack size', () => {
    const learned = new Map([['passata mutti', 'passata']]);
    expect(name('PASSATA MUTTI 400G', learned)).toEqual(['passata', null]);
  });

  it('tells a brand from an own-brand product', () => {
    expect(nameOnReceipt('LATTE INTERO COOP 1L', matcher, new Map()).ownBrand).toBe(true);
    expect(nameOnReceipt('PASSATA MUTTI 700G', matcher, new Map()).ownBrand).toBe(false);
  });
});

describe('the prices a receipt gives', () => {
  const prices = (text: string, id: string) => pricesOn(read(text).items[0]!, ingredientsById.get(id)!);

  it('uses the price of one, not of the whole line', () => {
    expect(prices('PASSATA MUTTI 700G   3,18\n2 x 1,59', 'passata')).toEqual({
      packSize: 700, packUnit: 'g', loose: false, normal: 159, reduced: null,
    });
  });

  it('uses the price per kilo for loose goods', () => {
    expect(prices('BANANE   1,24\n0,826 kg x 1,50 €/kg', 'banana')).toEqual({
      packSize: null, packUnit: 'g', loose: true, normal: 150, reduced: null,
    });
  });

  it('keeps the normal price and the reduced one apart', () => {
    expect(prices('PARMIGIANO 300G   6,90\nSCONTO SOCI   -1,40\nTOTALE   5,50', 'parmesan')).toMatchObject({
      normal: 690, reduced: { pence: 550, type: 'loyalty' },
    });
  });

  it('does not turn "2 for 3 euros" into a price for one', () => {
    expect(prices('PASSATA 700G   4,00\n2 x 2,00\nSCONTO   -1,00\nTOTALE   3,00', 'passata')).toMatchObject({
      normal: 200, reduced: null,
    });
  });

  it('turns the size into the unit the list uses, and leaves out one that does not fit', () => {
    expect(prices('LATTE 1L   1,45', 'milk')).toMatchObject({ packSize: 1000, packUnit: 'ml' });
    expect(prices('PASSATA 1L   1,45', 'passata')).toMatchObject({ packSize: expect.any(Number), packUnit: 'g' });
    expect(prices('BURRO X2   1,45', 'butter')).toMatchObject({ packSize: null });
  });

  it('gives none for a price that was not read', () => {
    expect(prices('BANANE    4%     3#\nTOTALE   9,99', 'banana')).toBeNull();
  });
});

describe('specks and creases on the paper', () => {
  it('still knows the total and the subtotal behind them', () => {
    const r = read('| PANE     1,30\n| SUBTOTALE     1,30\n3  TOTALE COMPLESSIVO     1,30');
    expect(r.items.map((i) => i.pence)).toEqual([130]);
    expect(r.total).toBe(130);
    expect(read('PANE     1,30\nrorALE COMPLESSIVO     1,30').total).toBe(130);
  });

  it('keeps an item whose price has a digit too many, to be checked', () => {
    expect(read('PANE     1,30\nTONNO 3X80G              2,719 B\nTOTALE    4,09').items[1]).toMatchObject({ pence: null, doubt: true });
  });
});
