import { useState } from 'react';
import { Header, InstallFirst, Segmented } from '../components/controls';
import { Icon } from '../components/Icon';
import { IdeaDetails } from '../components/IdeaDetails';
import { NO_SEARCH, RecipeSearch } from '../components/RecipeSearch';
import { Sheet } from '../components/Sheet';
import { addMeal, saveIdea } from '../data/store';
import type { Dish } from '../domain/cookbook';
import type { Country, Slot } from '../domain/types';
import { addDays, addWeeks, dayName, localDate, shortDate, weekStart } from '../domain/week';

interface Props {
  country: Country;
  week: string;
  setWeek: (week: string) => void;
}

export function RecipesScreen({ country, week, setWeek }: Props) {
  const [search, setSearch] = useState(NO_SEARCH);
  const [idea, setIdea] = useState<Dish | null>(null);
  return (
    <>
      <Header title="Recipes">
        <a className="button small" href="#/recipes/new" aria-label="New recipe">
          <Icon name="plus" /> New
        </a>
      </Header>
      <InstallFirst />
      <RecipeSearch country={country} value={search} onChange={setSearch} onIdea={setIdea} />
      {idea && (
        <Sheet close={() => setIdea(null)} title={country === 'IT' ? idea.it : idea.en}>
          <IdeaDetails dish={idea} country={country}>
            {(servings) => (
              <PlanIdea
                week={week}
                plan={async (date, slot) => {
                  await addMeal(date, await saveIdea(idea, country), servings, slot);
                  setWeek(weekStart(date));
                  window.location.hash = '#/week';
                }}
                save={async () => {
                  await saveIdea(idea, country);
                  setIdea(null);
                }}
              />
            )}
          </IdeaDetails>
        </Sheet>
      )}
    </>
  );
}

function PlanIdea(props: {
  week: string;
  plan: (date: string, slot: Slot) => Promise<void>;
  save: () => Promise<void>;
}) {
  const today = localDate();
  // Two weeks from today, or up to the end of the week being planned.
  const last = [addDays(today, 13), addDays(addWeeks(props.week, 1), -1)].sort()[1]!;
  const dates: string[] = [];
  for (let date = today; date <= last; date = addDays(date, 1)) dates.push(date);
  const [date, setDate] = useState(props.week > today ? props.week : today);
  const [slot, setSlot] = useState<Slot>('dinner');
  const [busy, setBusy] = useState(false);
  const once = (action: () => Promise<void>) => () => {
    setBusy(true);
    void action().finally(() => setBusy(false));
  };
  return (
    <div className="plan">
      <label className="stacked">
        Day
        <select value={date} onChange={(e) => setDate(e.target.value)}>
          {dates.map((d, n) => (
            <option key={d} value={d}>
              {n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${dayName(d)} ${shortDate(d)}`}
            </option>
          ))}
        </select>
      </label>
      <Segmented
        label="Meal"
        value={slot}
        options={[
          ['lunch', 'Lunch'],
          ['dinner', 'Dinner'],
        ]}
        onChange={setSlot}
      />
      <button type="button" className="button primary" disabled={busy} onClick={once(() => props.plan(date, slot))}>
        Add to the week
      </button>
      <button type="button" className="button" disabled={busy} onClick={once(props.save)}>
        Save to my recipes
      </button>
    </div>
  );
}
