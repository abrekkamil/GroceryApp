import type { Country } from './types';

export interface Store {
  id: string;
  name: string;
  country: Country;
  /** The loyalty card, when the store has separate prices for card holders. */
  card: string | null;
  /** Whose prices those found online are, where one name covers several companies. */
  onlineFrom?: string;
  /** Not compared until the user turns it on or saves a receipt from it. */
  extra?: true;
  /** How it is named at the top of a receipt, where its name alone will not do. */
  receipt?: RegExp;
}

export const STORES: Store[] = [
  { id: 'tesco', name: 'Tesco', country: 'UK', card: 'Clubcard' },
  { id: 'aldi', name: 'Aldi', country: 'UK', card: null },
  { id: 'asda', name: 'Asda', country: 'UK', card: null },
  { id: 'morrisons', name: 'Morrisons', country: 'UK', card: 'More Card' },
  { id: 'coop', name: 'Coop', country: 'IT', card: 'Carta Socio Coop', onlineFrom: 'Unicoop Etruria' },
  {
    // Its VAT number is on every receipt. A street or town called Firenze says nothing.
    id: 'unicoop-firenze', name: 'Unicoop Firenze', country: 'IT', card: 'Carta Socio', extra: true,
    receipt: /unicoop firenze|\bcoop\.fi\b|\b00407780485\b/,
  },
  { id: 'conad', name: 'Conad', country: 'IT', card: 'Carta Insieme' },
  { id: 'eurospin', name: 'Eurospin', country: 'IT', card: null },
  { id: 'carrefour', name: 'Carrefour', country: 'IT', card: 'Carta fedeltà', extra: true },
  {
    // The small shops have prices of their own. They are being renamed Express GS, until 2028.
    id: 'carrefour-express', name: 'Carrefour Express', country: 'IT', card: 'Carta fedeltà', extra: true,
    receipt: /carrefour express|\bexpress gs\b|\bgs express\b/,
  },
  { id: 'esselunga', name: 'Esselunga', country: 'IT', card: 'Carta Fìdaty', extra: true },
  { id: 'lidl', name: 'Lidl', country: 'IT', card: 'Lidl Plus', extra: true },
  { id: 'pam', name: 'Pam', country: 'IT', card: 'Carta fedeltà', extra: true },
  { id: 'penny', name: 'Penny', country: 'IT', card: 'Carta fedeltà', extra: true },
];

export const storeById = new Map(STORES.map((s) => [s.id, s]));
/** The stores compared until the user chooses others. */
export const firstStores = (country: Country): string[] =>
  STORES.filter((s) => s.country === country && !s.extra).map((s) => s.id);
export const storesIn = (country: Country): Store[] => STORES.filter((s) => s.country === country);
