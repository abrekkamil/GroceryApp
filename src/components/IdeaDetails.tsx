import { useState, type ReactNode } from 'react';
import { itemsOf, type Dish } from '../domain/cookbook';
import { formatPortion } from '../domain/format';
import { ingredientById } from '../domain/ingredients';
import type { Country } from '../domain/types';
import { namesFor, Stepper } from './controls';

/** What goes into a built-in dish, for the number of people chosen. */
export function IdeaDetails(props: {
  dish: Dish;
  country: Country;
  /** What can be done with it. */
  children: (servings: number) => ReactNode;
}) {
  const { dish, country } = props;
  const [servings, setServings] = useState(dish.servings);
  return (
    <>
      <div className="field-row">
        <span>Serves</span>
        <Stepper label="Servings" value={servings} onChange={setServings} />
      </div>
      <ul className="ingredients">
        {itemsOf(dish).map((item) => {
          const known = ingredientById.get(item.ingredientId ?? '');
          return (
            <li key={item.text}>
              <span className="name">{known ? namesFor(known.en, known.it, country)[0] : item.name}</span>
              <span className="amount">
                {item.amount !== null && item.unit
                  ? formatPortion((item.amount * servings) / dish.servings, item.unit)
                  : 'to taste'}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="hint">
        These are ordinary home amounts, without a method. You can change them in Recipes once the dish is saved. When you plan it, the ingredients go to your quick list.
      </p>
      {props.children(servings)}
    </>
  );
}
