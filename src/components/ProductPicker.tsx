import { useState } from 'react';
import type { Ingredients } from '../data/store';
import { searchNames } from '../domain/cookbook';
import { search } from '../domain/search';
import type { Country } from '../domain/types';
import { namesFor } from './controls';
import { Icon } from './Icon';
import { Tile } from './Tile';

const FEW = 6;

/** Finds a product by typing part of its name, in English or Italian. */
export function ProductPicker(props: {
  ingredients: Ingredients;
  country: Country;
  /** Shown before anything is typed. */
  suggestionId: string | null;
  choose: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const { ingredients, country, suggestionId } = props;
  const suggestion = ingredients.byId.get(suggestionId ?? '');
  const found = query.trim()
    ? search(query, ingredients.list.filter((i) => !i.ignore), (i) => ({ names: searchNames(i), ingredients: [] })).slice(0, FEW)
    : suggestion
      ? [suggestion]
      : [];
  return (
    <div className="picker">
      <div className="search">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search products"
          placeholder="Search products"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      {found.length > 0 && (
        <ul className="rows">
          {found.map((i) => {
            const [name, second] = namesFor(i.en, i.it, country);
            return (
              <li key={i.id} className="row">
                <button type="button" className="row-main" onClick={() => props.choose(i.id)}>
                  <Tile id={i.id} aisle={i.aisle} />
                  <span className="row-text">
                    <span className="name">{name}</span>
                    {second && <span className="from">{second}</span>}
                  </span>
                  <Icon name="next" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {query.trim() && found.length === 0 && <p className="hint">Nothing found. It still counts as spending.</p>}
    </div>
  );
}
