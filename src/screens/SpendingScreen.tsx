import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Empty, Header, Segmented } from '../components/controls';
import { Sheet } from '../components/Sheet';
import { deleteReceipt, loadReceipts, type SavedReceipt } from '../data/receipts';
import { formatMoney } from '../domain/format';
import { spending, type Spending } from '../domain/spending';
import type { Country } from '../domain/types';
import { localDate, shortDate, weekLabel } from '../domain/week';

export function SpendingScreen({ country }: { country: Country }) {
  const receipts = useLiveQuery(loadReceipts);
  const [chosen, setChosen] = useState<Country | null>(null);
  const [open, setOpen] = useState<SavedReceipt | null>(null);
  if (!receipts) return null;

  // Pounds and euros are never added up.
  const both = new Set(receipts.map((r) => r.country)).size > 1;
  const shown = both ? (chosen ?? country) : (receipts[0]?.country ?? country);
  const mine = receipts.filter((r) => r.country === shown);
  const s = spending(mine, shown, localDate());
  const money = (pence: number) => formatMoney(pence, shown);

  return (
    <>
      <Header title="Spending" />
      {both && (
        <Segmented label="Country" value={shown} options={[['IT', 'Italy'], ['UK', 'UK']]} onChange={setChosen} />
      )}
      <a className="button primary wide" href="#/spending/new">
        Add a receipt
      </a>

      {mine.length === 0 ? (
        <Empty picture="🧾" title="No receipts yet">
          <p>Photograph a receipt to see what you spend and to save its prices for your list.</p>
        </Empty>
      ) : (
        <>
          <section className="hero" aria-label="Spent">
            <p>This month</p>
            <p className="hero-total">{money(s.month)}</p>
            <dl className="hero-facts">
              <div>
                <dt>Last month</dt>
                <dd>{money(s.lastMonth)}</dd>
              </div>
              <div>
                <dt>This week</dt>
                <dd>{money(s.week)}</dd>
              </div>
              <div>
                <dt>Last week</dt>
                <dd>{money(s.lastWeek)}</dd>
              </div>
            </dl>
          </section>
          <Weeks weeks={s.weeks} money={money} />

          <section className="group">
            <h2>
              Receipts <span>{mine.length}</span>
            </h2>
            <ul className="card rows">
              {mine.map((r) => (
                <li key={r.id} className="row">
                  <button type="button" className="row-main" onClick={() => setOpen(r)}>
                    <span className="store-badge" data-store={r.storeId ?? ''} aria-hidden="true">
                      {r.shop.charAt(0)}
                    </span>
                    <span className="row-text">
                      <span className="name">{r.shop}</span>
                      <span className="from">
                        {shortDate(r.date)}, {r.lines.length} {r.lines.length === 1 ? 'item' : 'items'}
                      </span>
                    </span>
                    <span className="cost">{money(r.pence)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {open && (
        <Sheet title={`${open.shop}, ${shortDate(open.date)}`} close={() => setOpen(null)}>
          <ul className="rows">
            {open.lines.map((l, n) => (
              <li key={n} className="row">
                <span className="row-text">{l.name}</span>
                <span className="cost">{l.pence === null ? '?' : money(l.pence)}</span>
              </li>
            ))}
            <li className="row">
              <strong className="row-text">Total</strong>
              <strong className="cost">{money(open.pence)}</strong>
            </li>
          </ul>
          <button
            className="button danger"
            type="button"
            onClick={async () => {
              if (!window.confirm('Delete this receipt? The prices it gave are removed too.')) return;
              await deleteReceipt(open.id);
              setOpen(null);
            }}
          >
            Delete receipt
          </button>
        </Sheet>
      )}
    </>
  );
}

/** One bar for each week, with its amount written out, so nothing has to be tapped or guessed. */
function Weeks({ weeks, money }: { weeks: Spending['weeks']; money: (pence: number) => string }) {
  const first = weeks.findIndex((w) => w.pence > 0);
  if (first < 0) return null;
  const most = Math.max(...weeks.map((w) => w.pence));
  return (
    <section className="group">
      <h2>By week</h2>
      <ul className="card panel weeks">
        {weeks
          .slice(first)
          .reverse()
          .map((w) => (
            <li key={w.start}>
              <span>{weekLabel(w.start)}</span>
              <span className="week-bar" aria-hidden="true">
                <span style={{ width: `${(w.pence / most) * 100}%` }} />
              </span>
              <span className="cost">{money(w.pence)}</span>
            </li>
          ))}
      </ul>
    </section>
  );
}
