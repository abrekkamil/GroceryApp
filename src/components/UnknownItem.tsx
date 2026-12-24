import { useId, useState } from 'react';
import { addIngredient, addIngredientName } from '../data/names';
import type { Ingredients } from '../data/store';
import { AISLES } from '../domain/ingredients';
import type { AisleId, BaseUnit, ParsedLine } from '../domain/types';
import { capital } from './controls';

interface Props {
  item: ParsedLine;
  amount: string;
  ingredients: Ingredients;
}

/** A line the app could not place. The user decides; the app only suggests. */
export function UnknownItem({ item, amount, ingredients }: Props) {
  const [mode, setMode] = useState<'closed' | 'match' | 'new'>('closed');
  const suggestion = item.suggestionId ? ingredients.byId.get(item.suggestionId) : undefined;

  return (
    <li className="unknown">
      <p>
        <span className="amount">{amount}</span> <span className="name">{item.name}</span>
        <span className="from">Not recognised</span>
      </p>
      <div className="choices">
        {suggestion && mode === 'closed' && (
          <button
            className="button"
            type="button"
            onClick={() => void addIngredientName(item.name, suggestion.id)}
          >
            Same as {suggestion.en}
          </button>
        )}
        {mode !== 'match' && (
          <button className="button" type="button" onClick={() => setMode('match')}>
            Choose from list
          </button>
        )}
        {mode !== 'new' && (
          <button className="button" type="button" onClick={() => setMode('new')}>
            Save as new
          </button>
        )}
      </div>
      {mode === 'match' && <MatchForm item={item} ingredients={ingredients} />}
      {mode === 'new' && <NewForm item={item} />}
    </li>
  );
}

function MatchForm({ item, ingredients }: Omit<Props, 'amount'>) {
  const id = useId();
  const sorted = [...ingredients.list]
    .filter((i) => !i.ignore)
    .sort((a, b) => a.en.localeCompare(b.en, 'en-GB'));
  return (
    <div className="mini-form">
      <label htmlFor={id}>"{item.name}" is the same as</label>
      <select
        id={id}
        defaultValue=""
        onChange={(e) => e.target.value && void addIngredientName(item.name, e.target.value)}
      >
        <option value="" disabled>
          Choose an ingredient
        </option>
        {sorted.map((i) => (
          <option key={i.id} value={i.id}>
            {i.en} / {i.it}
          </option>
        ))}
      </select>
    </div>
  );
}

function NewForm({ item }: { item: ParsedLine }) {
  const id = useId();
  const [en, setEn] = useState(capital(item.name));
  const [it, setIt] = useState('');
  const [aisle, setAisle] = useState<AisleId>('other');
  const [base, setBase] = useState<BaseUnit>(
    ['ml', 'cl', 'dl', 'l', 'tsp', 'tbsp'].includes(item.unit ?? '')
      ? 'ml'
      : ['g', 'kg', 'etto', 'oz', 'lb'].includes(item.unit ?? '')
        ? 'g'
        : 'piece',
  );
  const [cupboard, setCupboard] = useState(false);

  const save = async () => {
    if (!en.trim()) return;
    const newId = await addIngredient({ en, it, aisle, base, cupboard });
    // Keep the recipe's own wording working too, if the name was changed.
    await addIngredientName(item.name, newId);
  };

  return (
    <div className="mini-form">
      <label htmlFor={`${id}-en`}>English name</label>
      <input id={`${id}-en`} value={en} onChange={(e) => setEn(e.target.value)} />
      <label htmlFor={`${id}-it`}>Italian name (optional)</label>
      <input id={`${id}-it`} value={it} onChange={(e) => setIt(e.target.value)} lang="it" />
      <label htmlFor={`${id}-aisle`}>Aisle</label>
      <select id={`${id}-aisle`} value={aisle} onChange={(e) => setAisle(e.target.value as AisleId)}>
        {AISLES.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-base`}>Measured by</label>
      <select id={`${id}-base`} value={base} onChange={(e) => setBase(e.target.value as BaseUnit)}>
        <option value="g">Weight (g)</option>
        <option value="ml">Volume (ml)</option>
        <option value="piece">Pieces</option>
      </select>
      <label className="check">
        <input type="checkbox" checked={cupboard} onChange={(e) => setCupboard(e.target.checked)} />
        Usually in the cupboard
      </label>
      <button className="button primary" type="button" disabled={!en.trim()} onClick={() => void save()}>
        Save ingredient
      </button>
    </div>
  );
}
