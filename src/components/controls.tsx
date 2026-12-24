import { useState, type FormEvent, type ReactNode } from 'react';
import type { Row } from '../domain/rows';
import { storeById } from '../domain/stores';
import type { Country } from '../domain/types';
import { addWeeks, localDate, weekLabel, weekStart } from '../domain/week';
import { ListSwitcher } from './ListSwitcher';
import { Icon } from './Icon';

export const Header = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="top">
    <div className="top-title">
      <ListSwitcher />
      <h1>{title}</h1>
    </div>
    <div className="top-actions">
      {children}
      <a className="icon-button" href="#/settings" aria-label="Settings">
        <Icon name="settings" />
      </a>
    </div>
  </header>
);

export function Stepper(props: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  max?: number;
}) {
  const { value, onChange, label, max = 50 } = props;
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Fewer servings" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Icon name="minus" />
      </button>
      <output>{value}</output>
      <button type="button" aria-label="More servings" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

export function WeekPicker({ week, setWeek }: { week: string; setWeek: (week: string) => void }) {
  const thisWeek = weekStart(localDate());
  const relative =
    week === thisWeek ? 'This week' : week === addWeeks(thisWeek, 1) ? 'Next week' : 'Week of';
  return (
    <div className="week-picker">
      <button
        type="button"
        aria-label="Previous week"
        disabled={week <= thisWeek}
        onClick={() => setWeek(addWeeks(week, -1))}
      >
        <Icon name="back" />
      </button>
      <p aria-live="polite">
        <strong>{relative}</strong> <span>{weekLabel(week)}</span>
      </p>
      <button type="button" aria-label="Next week" onClick={() => setWeek(addWeeks(week, 1))}>
        <Icon name="next" />
      </button>
    </div>
  );
}

export function AddForm(props: { label: string; placeholder: string; add: (text: string) => Promise<unknown> }) {
  const [text, setText] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    // Empty at once, so the next item can be typed while this one is saved.
    setText('');
    try {
      await props.add(text);
    } catch (e) {
      setText((next) => next || text);
      throw e;
    }
  };
  return (
    <form className="add" onSubmit={submit}>
      <input
        aria-label={props.label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={props.placeholder}
        autoComplete="off"
        enterKeyHint="done"
      />
      {/* Pressing it leaves the keyboard open for the next item. */}
      <button
        className="button primary"
        type="submit"
        disabled={!text.trim()}
        onMouseDown={(e) => e.preventDefault()}
      >
        Add
      </button>
    </form>
  );
}

export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: [value: T, name: string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={props.label}>
      {props.options.map(([value, name]) => (
        <label key={value}>
          <input
            type="radio"
            name={props.label}
            checked={props.value === value}
            onChange={() => props.onChange(value)}
          />
          <span>{name}</span>
        </label>
      ))}
    </div>
  );
}

export const Empty = ({ picture, title, children }: { picture: string; title: string; children: ReactNode }) => (
  <div className="empty">
    <span className="empty-picture" aria-hidden="true">
      {picture}
    </span>
    <h2>{title}</h2>
    {children}
  </div>
);

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** In Italy the Italian name leads, with the English one below it. */
export const namesFor = (en: string, it: string | null, country: Country): [string, string | null] =>
  country === 'IT' && it ? [it, it === en ? null : en] : [capital(en), null];

/** Marks offers, so a low price that will not last is not a surprise. */
export const storeNames = (row: Pick<Row, 'onOffer'>, storeIds: string[]): string[] =>
  storeIds.map((id) => `${storeById.get(id)!.name}${row.onOffer.includes(id) ? ' (offer)' : ''}`);

export const isInstalled = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export const isAppleMobile = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Recipes typed in Safari do not follow the user into the installed app. */
export function InstallFirst() {
  if (!isAppleMobile() || isInstalled()) return null;
  return (
    <p className="notice">
      <strong>Install the app before adding recipes.</strong> Tap Share, then Add to Home Screen.
      Recipes entered here in Safari do not move to the installed app.
    </p>
  );
}
