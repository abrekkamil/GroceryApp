import { useId } from 'react';
import { kindsOf } from '../domain/ingredients';

/** Gala, Pink Lady or any: only for things that are sold in several kinds. */
export function KindPicker(props: { itemKey: string; kind: string | null; choose: (kind: string | null) => void }) {
  const { itemKey, kind, choose } = props;
  const id = useId();
  const kinds = kindsOf(itemKey);
  if (kinds.length === 0) return null;
  const chip = (one: string | null, text: string) => (
    <button key={text} type="button" className="chip" aria-pressed={kind === one} onClick={() => choose(one)}>
      {text}
    </button>
  );
  return (
    <section className="kinds" aria-labelledby={id}>
      <h3 id={id}>Which kind?</h3>
      <div className="chips">
        {chip(null, 'Any kind')}
        {kinds.map((k) => chip(k.id, k.short!))}
      </div>
    </section>
  );
}
