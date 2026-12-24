import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { Header, Stepper, WeekPicker } from '../components/controls';
import { Icon } from '../components/Icon';
import { IdeaDetails } from '../components/IdeaDetails';
import { NO_SEARCH, RecipeSearch } from '../components/RecipeSearch';
import { Sheet } from '../components/Sheet';
import { cookMeal, uncookMeal } from '../data/home';
import { addMeal, changeMealServings, loadWeek, removeMeal, saveIdea } from '../data/store';
import type { Dish } from '../domain/cookbook';
import type { Country, Meal, Slot } from '../domain/types';
import { byDayAndSlot, dayName, daysOfWeek, localDate, shortDate } from '../domain/week';

const SLOTS: Record<Slot, string> = { lunch: 'Lunch', dinner: 'Dinner' };

interface Props {
  country: Country;
  week: string;
  setWeek: (week: string) => void;
}

export function WeekScreen({ country, week, setWeek }: Props) {
  const data = useLiveQuery(() => loadWeek(week), [week]);
  const [addingTo, setAddingTo] = useState<{ date: string; slot: Slot } | null>(null);
  const today = localDate();

  return (
    <>
      <Header title="Week" />
      <WeekPicker week={week} setWeek={setWeek} />

      <ol className="days">
        {daysOfWeek(week).map((date) => {
          const meals = byDayAndSlot(data?.meals ?? [], date);
          return (
            <li key={date} className={date === today ? 'card day today' : 'card day'}>
              <div className="day-head">
                <h2>
                  {dayName(date)} <span>{date === today ? 'Today' : shortDate(date)}</span>
                </h2>
                <div className="day-add">
                  {(['lunch', 'dinner'] as const).map((slot) => (
                    <button
                      key={slot}
                      className="button small"
                      type="button"
                      aria-label={`Add ${slot} on ${dayName(date)}`}
                      onClick={() => setAddingTo({ date, slot })}
                    >
                      <Icon name="plus" /> {SLOTS[slot]}
                    </button>
                  ))}
                </div>
              </div>
              {[...meals.lunch, ...meals.dinner].map((meal: Meal) => {
                const name = data?.recipes.get(meal.recipeId)?.name ?? 'Recipe';
                return (
                  <div key={meal.id} className={meal.cookedAt ? 'meal cooked' : 'meal'}>
                    <div className="meal-head">
                      <div>
                        <p className="from">{SLOTS[meal.slot ?? 'dinner']}</p>
                        <a href={`#/recipes/${meal.recipeId}`}>{name}</a>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove ${name} from ${dayName(date)}`}
                        onClick={() => void removeMeal(meal.id)}
                      >
                        <Icon name="close" />
                      </button>
                    </div>
                    <div className="meal-actions">
                      {meal.cookedAt ? (
                        <>
                          <span className="good">Cooked for {meal.servings}</span>
                          <button className="button small" type="button" onClick={() => void uncookMeal(meal.id)}>
                            Undo
                          </button>
                        </>
                      ) : (
                        <>
                          <Stepper
                            label={`Servings of ${name}`}
                            value={meal.servings}
                            onChange={(n) => void changeMealServings(meal.id, n - meal.servings)}
                          />
                          <button
                            className="button small"
                            type="button"
                            aria-label={`Mark ${name} as cooked`}
                            onClick={() => void cookMeal(meal.id)}
                          >
                            <Icon name="pot" /> Cooked
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </li>
          );
        })}
      </ol>
      <p className="hint">Tapping "Cooked" takes the ingredients out of what you have at home.</p>

      {addingTo && <MealPicker {...addingTo} country={country} close={() => setAddingTo(null)} />}
    </>
  );
}

function MealPicker(props: { date: string; slot: Slot; country: Country; close: () => void }) {
  const { date, slot, country, close } = props;
  const [search, setSearch] = useState(NO_SEARCH);
  const [idea, setIdea] = useState<Dish | null>(null);
  // A double tap must not plan the dish twice.
  const adding = useRef(false);
  const add = async (recipe: () => Promise<string>, servings: number) => {
    if (adding.current) return;
    adding.current = true;
    await addMeal(date, await recipe(), servings, slot);
    close();
  };
  const title = idea ? (country === 'IT' ? idea.it : idea.en) : `${SLOTS[slot]} on ${dayName(date)}`;
  return (
    <Sheet close={close} title={title} page={idea?.id ?? 'search'} tall>
      {idea ? (
        <IdeaDetails key={idea.id} dish={idea} country={country}>
          {(servings) => (
            <div className="plan">
              <button
                type="button"
                className="button primary"
                onClick={() => void add(() => saveIdea(idea, country), servings)}
              >
                Add to {dayName(date)} {slot}
              </button>
              <button type="button" className="button" onClick={() => setIdea(null)}>
                Back to the search
              </button>
            </div>
          )}
        </IdeaDetails>
      ) : (
        <RecipeSearch
          country={country}
          value={search}
          onChange={setSearch}
          onIdea={setIdea}
          onRecipe={(r) => void add(async () => r.id, r.servings)}
        />
      )}
    </Sheet>
  );
}
