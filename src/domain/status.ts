import type { ListLine } from './combine';
import type { AtHome } from './home';
import type { StatusState } from './types';

export type LineState = 'to-buy' | 'bought' | 'at-home' | 'check' | 'off';

export interface LineStatus {
  state: LineState;
  /** What is still to buy, in the line's unit. */
  remaining: number | null;
  /** What was already ticked before the plan grew. */
  already: number;
}

const EPS = 1e-6;

type Saved = { state: StatusState; amount: number | null } | undefined;

/** Left out this week. Once more is needed than was left out, the whole line is back. */
export const isOff = (line: ListLine, saved: Saved): boolean =>
  saved?.state === 'off' && (line.amount === null || saved.amount === null || line.amount <= saved.amount + EPS);

const NOTHING: AtHome = { measured: 0, some: false };

/**
 * Works out where a line stands from what the week needs, what is at home and
 * what the user last tapped.
 */
export function applyStatus(
  line: ListLine,
  saved: Saved,
  home: AtHome = NOTHING,
): LineStatus {
  const { amount } = line;
  const done = (state: 'bought' | 'at-home', already = 0): LineStatus => ({ state, remaining: 0, already });
  const buy = (remaining: number | null, already = 0): LineStatus => ({ state: 'to-buy', remaining, already });

  if (isOff(line, saved)) return { state: 'off', remaining: 0, already: 0 };

  switch (saved?.state) {
    // The user tapped "Need it", so what is at home does not count.
    case 'to-buy':
      return buy(amount);

    case 'bought':
    case 'at-home': {
      // A bottle of oil covers one more spoonful, but five onions do not cover eight.
      if (line.cupboard || amount === null || saved.amount === null) return done(saved.state, saved.amount ?? 0);
      const short = amount - saved.amount - home.measured;
      return short > EPS ? buy(short, saved.amount) : done(saved.state, saved.amount);
    }

    default: {
      const has = home.some || home.measured > EPS;
      if (line.cupboard) return has ? done('at-home') : { state: 'check', remaining: amount, already: 0 };
      if (amount === null) return has ? done('at-home') : buy(null);
      const short = amount - home.measured;
      return short > EPS ? buy(short) : done('at-home');
    }
  }
}
