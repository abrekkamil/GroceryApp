import { useState } from 'react';
import type { Ingredients } from '../data/store';
import { formatMoney } from '../domain/format';
import type { ReviewItem } from '../domain/review';
import type { Country, Unit } from '../domain/types';
import { namesFor } from './controls';
import { MoneyField } from './MoneyField';
import { ProductPicker } from './ProductPicker';
import { Sheet } from './Sheet';
import { Tile } from './Tile';

const UNITS: [Unit, string][] = [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'l'], ['piece', 'pieces']];

/** Everything that was read from one line, next to that line of the photo. */
export function ReceiptItemSheet(props: {
  item: ReviewItem;
  picture: string | undefined;
  country: Country;
  ingredients: Ingredients;
  change: (change: Partial<ReviewItem>) => void;
  remove: () => void;
  close: () => void;
}) {
  const { item, country, ingredients, change } = props;
  const [size, setSize] = useState(item.pack ? String(item.pack.amount) : '');
  const [unit, setUnit] = useState<Unit>(item.pack?.unit ?? 'g');
  const [count, setCount] = useState(String(item.count));
  const [picking, setPicking] = useState(item.ingredientId === null);
  // A new field for each reading that is chosen, so it shows that price.
  const [chosen, setChosen] = useState(0);
  const product = ingredients.byId.get(item.ingredientId ?? '');

  const setPack = (text: string, next: Unit) => {
    setSize(text);
    setUnit(next);
    const amount = Number(text.replace(',', '.'));
    change({ pack: amount > 0 ? { amount, unit: next } : null });
  };

  return (
    <Sheet title={item.text || 'New item'} close={props.close}>
      {props.picture && <img className="strip" src={props.picture} alt="This line in the photo" />}

      <div className="price-fields">
        <MoneyField key={chosen} label="Price paid" value={item.pence} country={country} onChange={(pence) => change({ pence })} />
        <MoneyField label="Discount" value={item.discount} country={country} onChange={(p) => change({ discount: p ?? 0 })} />
      </div>
      {item.options.length > 1 && (
        <div className="choices">
          {item.options.map((pence) => (
            <button
              key={pence}
              className="button small"
              type="button"
              onClick={() => {
                change({ pence });
                setChosen(chosen + 1);
              }}
            >
              {formatMoney(pence, country)}
            </button>
          ))}
        </div>
      )}

      {item.weight ? (
        <div className="price-fields">
          <MoneyField
            label="Price per kg"
            value={item.weight.perKg}
            country={country}
            onChange={(perKg) => change({ weight: { grams: item.weight!.grams, perKg: perKg ?? 0 } })}
          />
        </div>
      ) : (
        <div className="price-fields">
          <label>
            <span>How many packs</span>
            <span className="money">
              <input
                inputMode="numeric"
                value={count}
                onChange={(e) => {
                  setCount(e.target.value);
                  change({ count: Math.max(1, Math.floor(Number(e.target.value)) || 1) });
                }}
                autoComplete="off"
                enterKeyHint="done"
              />
            </span>
          </label>
          <label>
            <span>Size of one pack</span>
            <span className="money">
              <input
                inputMode="decimal"
                value={size}
                onChange={(e) => setPack(e.target.value, unit)}
                autoComplete="off"
                enterKeyHint="done"
              />
              <select aria-label="Pack size unit" value={unit} onChange={(e) => setPack(size, e.target.value as Unit)}>
                {UNITS.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>
      )}

      <section>
        <h3>Product</h3>
        {product && !picking ? (
          <div className="chosen">
            <Tile id={product.id} aisle={product.aisle} />
            <span className="name">{namesFor(product.en, product.it, country)[0]}</span>
            <button className="button small" type="button" onClick={() => setPicking(true)}>
              Change
            </button>
          </div>
        ) : (
          <ProductPicker
            ingredients={ingredients}
            country={country}
            suggestionId={item.suggestionId}
            choose={(ingredientId) => {
              change({ ingredientId, text: item.text || ingredients.byId.get(ingredientId)!.en });
              setPicking(false);
            }}
          />
        )}
      </section>

      <div className="actions">
        <button className="button primary" type="button" onClick={props.close}>
          Done
        </button>
        <button className="button danger" type="button" onClick={props.remove}>
          Remove item
        </button>
      </div>
    </Sheet>
  );
}
