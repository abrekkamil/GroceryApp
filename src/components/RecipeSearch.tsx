import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type ReactNode } from 'react';
import { writeRecipe } from '../data/draft';
import { loadIngredients, loadRecipeBook } from '../data/store';
import { COOKBOOK, findIdeas, KINDS, linesOf, searchNames, type Dish, type KindId } from '../domain/cookbook';
import { search } from '../domain/search';
import type { Country, Recipe } from '../domain/types';
import { capital, namesFor } from './controls';
import { Icon } from './Icon';
import { KindTile } from './Tile';

/** Kept by the screen, so the search is still there after looking at a dish. */
export interface Search {
  query: string;
  kind: KindId | null;
}

export const NO_SEARCH: Search = { query: '', kind: null };

const FEW_RECIPES = 6;
const FEW_IDEAS = 20;
const ideaById = new Map(COOKBOOK.map((d) => [d.id, d]));
const countOf = (n: number) => `${n} ${n === 1 ? 'ingredient' : 'ingredients'}`;

export function RecipeSearch(props: {
  country: Country;
  value: Search;
  onChange: (value: Search) => void;
  onIdea: (dish: Dish) => void;
  /** Adds one of the user's own recipes. Without it, they open in the editor. */
  onRecipe?: (recipe: Recipe) => void;
}) {
  const { country, value, onChange, onIdea, onRecipe } = props;
  const { query, kind } = value;
  const [allRecipes, setAllRecipes] = useState(false);
  const [allIdeas, setAllIdeas] = useState(false);
  const data = useLiveQuery(async () => ({ book: await loadRecipeBook(), byId: (await loadIngredients()).byId }));
  if (!data) return null;

  const { book, byId } = data;
  const typed = query.trim();
  const mine = search(query, book, ({ recipe, ingredientIds, unknown }) => {
    const idea = ideaById.get(recipe.ideaId ?? '');
    return {
      names: [recipe.name, ...(idea ? [idea.en, idea.it] : [])],
      ingredients: [
        ...unknown,
        ...ingredientIds.flatMap((id) => {
          const ingredient = byId.get(id);
          return ingredient ? searchNames(ingredient) : [];
        }),
      ],
    };
  });
  const saved = new Set(book.map((b) => b.recipe.ideaId));
  const matches = findIdeas(query).filter((d) => !saved.has(d.id));
  // Only offers kinds that have something to show.
  const kinds = KINDS.filter((k) => matches.some((d) => d.kind === k.id));
  const chosen = kinds.some((k) => k.id === kind) ? kind : null;
  const ideas = chosen ? matches.filter((d) => d.kind === chosen) : matches;
  const shownRecipes = allRecipes || typed ? mine : mine.slice(0, FEW_RECIPES);
  const shownIdeas = allIdeas ? ideas : ideas.slice(0, FEW_IDEAS);
  const nothing = mine.length === 0 && matches.length === 0;

  return (
    <div className="recipe-search">
      <div className="search">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search recipes"
          placeholder="Dish or ingredient"
          value={query}
          onChange={(e) => {
            setAllIdeas(false);
            onChange({ query: e.target.value, kind });
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {query && (
          <button type="button" className="icon-button" aria-label="Clear search" onClick={() => onChange({ query: '', kind })}>
            <Icon name="close" />
          </button>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {typed && !nothing ? `${mine.length + matches.length} found` : ''}
      </p>

      {nothing && (
        <div className="empty">
          <h3>No recipe found for "{typed}"</h3>
          <p>Try the name of one ingredient, or add the recipe yourself.</p>
          <button type="button" className="button primary" onClick={() => writeRecipe(capital(typed))}>
            Write it yourself
          </button>
        </div>
      )}

      {mine.length > 0 && (
        <section className="group">
          <h2>
            Your recipes <span>{mine.length}</span>
          </h2>
          <ul className="card rows">
            {shownRecipes.map(({ recipe, ingredientIds, unknown }) => {
              const about = `Serves ${recipe.servings}, ${countOf(ingredientIds.length + unknown.length)}`;
              const tile = <KindTile kind={ideaById.get(recipe.ideaId ?? '')?.kind} />;
              return (
                <li key={recipe.id} className="row">
                  {onRecipe ? (
                    <button type="button" className="row-main" onClick={() => onRecipe(recipe)}>
                      <Entry tile={tile} name={recipe.name} about={about} />
                      <Icon name="plus" />
                    </button>
                  ) : (
                    <a className="row-main" href={`#/recipes/${recipe.id}`}>
                      <Entry tile={tile} name={recipe.name} about={about} />
                      <Icon name="next" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          {shownRecipes.length < mine.length && (
            <button type="button" className="button wide" onClick={() => setAllRecipes(true)}>
              Show all {mine.length} of your recipes
            </button>
          )}
        </section>
      )}

      {matches.length > 0 && (
        <section className="group">
          <h2>
            Ideas <span>{ideas.length}</span>
          </h2>
          {kinds.length > 1 && (
            <div className="chips" role="group" aria-label="Kind of dish">
              {[null, ...kinds].map((k) => (
                <button
                  key={k?.id ?? 'all'}
                  type="button"
                  className="chip"
                  aria-pressed={chosen === (k?.id ?? null)}
                  onClick={() => {
                    setAllIdeas(false);
                    onChange({ query, kind: k?.id ?? null });
                  }}
                >
                  {k?.name ?? 'All'}
                </button>
              ))}
            </div>
          )}
          <ul className="card rows">
            {shownIdeas.map((dish) => {
              const [name, other] = namesFor(dish.en, dish.it, country);
              const second = other ?? (dish.it === dish.en ? null : dish.it);
              const count = countOf(linesOf(dish).length);
              return (
                <li key={dish.id} className="row">
                  <button type="button" className="row-main" onClick={() => onIdea(dish)}>
                    <Entry
                      tile={<KindTile kind={dish.kind} />}
                      name={name}
                      about={second ? `${second}, ${count}` : count}
                    />
                    <Icon name="next" />
                  </button>
                </li>
              );
            })}
          </ul>
          {shownIdeas.length < ideas.length && (
            <button type="button" className="button wide" onClick={() => setAllIdeas(true)}>
              Show all {ideas.length} ideas
            </button>
          )}
        </section>
      )}
    </div>
  );
}

const Entry = ({ tile, name, about }: { tile: ReactNode; name: string; about: string }) => (
  <>
    {tile}
    <span className="row-text">
      <span className="name">{name}</span>
      <span className="from">{about}</span>
    </span>
  </>
);
