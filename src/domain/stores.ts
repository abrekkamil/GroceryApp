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
}

export const STORES: Store[] = [
  { id: 'tesco', name: 'Tesco', country: 'UK', card: 'Clubcard' },
  { id: 'aldi', name: 'Aldi', country: 'UK', card: null },
  { id: 'asda', name: 'Asda', country: 'UK', card: null },
  { id: 'morrisons', name: 'Morrisons', country: 'UK', card: 'More Card' },
  { id: 'coop', name: 'Coop', country: 'IT', card: 'Carta Socio Coop', onlineFrom: 'Unicoop Etruria' },
  { id: 'conad', name: 'Conad', country: 'IT', card: 'Carta Insieme' },
  { id: 'eurospin', name: 'Eurospin', country: 'IT', card: null },
  { id: 'carrefour', name: 'Carrefour', country: 'IT', card: 'Carta fedeltà', extra: true },
];

export const storeById = new Map(STORES.map((s) => [s.id, s]));
/** The stores compared until the user chooses others. */
export const firstStores = (country: Country): string[] =>
  STORES.filter((s) => s.country === country && !s.extra).map((s) => s.id);
export const storesIn = (country: Country): Store[] => STORES.filter((s) => s.country === country);
