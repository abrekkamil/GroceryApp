import { useState } from 'react';
import { currency, readPrice } from '../domain/format';
import type { Country } from '../domain/types';

/** A price that can be corrected. Keeps what was typed, and reports only real prices. */
export function MoneyField(props: {
  label: string;
  value: number | null;
  country: Country;
  onChange: (pence: number | null) => void;
}) {
  const [text, setText] = useState(props.value ? (props.value / 100).toFixed(2) : '');
  return (
    <label>
      <span>{props.label}</span>
      <span className="money">
        <span aria-hidden="true">{currency(props.country)}</span>
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            props.onChange(readPrice(e.target.value));
          }}
          placeholder="0.00"
          autoComplete="off"
          enterKeyHint="done"
        />
      </span>
    </label>
  );
}
