import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { InstallFirst, Stepper } from '../components/controls';
import { UnknownItem } from '../components/UnknownItem';
import { db } from '../data/db';
import { clearDraft, readDraft, saveDraft, type Draft } from '../data/draft';
import { deleteRecipe, loadIngredients, saveRecipe } from '../data/store';
import { formatAsWritten } from '../domain/format';
import { parseRecipeText } from '../domain/parse';
import type { Country } from '../domain/types';

const EXAMPLE = '400 g spaghetti\n2 spicchi d’aglio\n3 onions, chopped\nSale q.b.';

export function RecipeEditor({ id, country }: { id: string | null; country: Country }) {
  const [draft, setDraft] = useState<Draft | null>(
    () => readDraft(id) ?? (id ? null : { name: '', servings: 4, text: '' }),
  );
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const ingredients = useLiveQuery(loadIngredients);

  useEffect(() => {
    if (draft || !id) return;
    void db.recipes.get(id).then((r) => {
      if (r && !r.deletedAt) setDraft({ name: r.name, servings: r.servings, text: r.ingredientsText });
      else setMissing(true);
    });
  }, [draft, id]);

  const items = useMemo(
    () => (draft && ingredients ? parseRecipeText(draft.text, ingredients.matcher) : []),
    [draft, ingredients],
  );

  if (missing) {
    return (
      <div className="empty">
        <h1>This recipe has been deleted</h1>
        <a className="button primary" href="#/recipes">
          Back to recipes
        </a>
      </div>
    );
  }
  if (!draft || !ingredients) return null;

  const change = (part: Partial<Draft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    setError('');
    saveDraft(id, next);
  };
  const leave = () => {
    clearDraft(id);
    window.location.hash = '#/recipes';
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) return setError('Give the recipe a name.');
    if (items.length === 0) return setError('Add at least one ingredient.');
    await saveRecipe({
      ...(id ? { id } : {}),
      name: draft.name,
      servings: draft.servings,
      ingredientsText: draft.text,
    });
    // Asks the browser not to clear saved recipes when the phone is short of space.
    void navigator.storage?.persist?.();
    leave();
  };
  const remove = async () => {
    if (!id || !window.confirm(`Delete "${draft.name}"? It is also removed from your week plans.`)) return;
    await deleteRecipe(id);
    leave();
  };
  const unknown = items.filter((i) => !i.ingredientId).length;

  return (
    <form className="editor" onSubmit={save}>
      <header className="top">
        <h1>{id ? 'Edit recipe' : 'New recipe'}</h1>
        <button className="button small" type="button" onClick={leave}>
          Cancel
        </button>
      </header>
      {!id && <InstallFirst />}

      <label htmlFor="recipe-name">Name</label>
      <input
        id="recipe-name"
        value={draft.name}
        onChange={(e) => change({ name: e.target.value })}
        autoComplete="off"
      />

      <div className="field-row">
        <span>Serves</span>
        <Stepper label="Servings" value={draft.servings} onChange={(servings) => change({ servings })} />
      </div>

      <label htmlFor="recipe-text">Ingredients, one per line</label>
      <textarea
        id="recipe-text"
        rows={8}
        value={draft.text}
        placeholder={EXAMPLE}
        onChange={(e) => change({ text: e.target.value })}
        spellCheck={false}
      />

      {items.length > 0 && (
        <section className="preview" aria-label="How each line was understood">
          <h2>How it was understood</h2>
          <p className="hint">
            {unknown === 0
              ? 'Every ingredient was recognised.'
              : `${unknown} not recognised. ${unknown === 1 ? 'It keeps its' : 'Each keeps its'} own line on the list unless you match it.`}
          </p>
          <ul className="card">
            {items.map((item, n) => {
              const known = item.ingredientId ? ingredients.byId.get(item.ingredientId) : undefined;
              const amount =
                item.amount !== null && item.unit
                  ? formatAsWritten(item.amount, item.unit)
                  : known?.cupboard
                    ? 'to taste'
                    : 'no amount';
              if (!known) {
                return (
                  <UnknownItem key={`${n}-${item.name}`} item={item} amount={amount} ingredients={ingredients} />
                );
              }
              return (
                <li key={n} className="understood">
                  <span className="amount">{amount}</span>
                  <span className="name">{country === 'IT' ? known.it : known.en}</span>
                  {known.cupboard && <span className="from">Cupboard</span>}
                  {known.ignore && <span className="from">Not added to the list</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="button primary" type="submit">
          Save recipe
        </button>
        {id && (
          <button className="button danger" type="button" onClick={remove}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
