import { useLiveQuery } from 'dexie-react-hooks';
import { loadReceipts } from '../data/receipts';
import { formatMoney } from '../domain/format';
import { spending } from '../domain/spending';
import type { Country } from '../domain/types';
import { localDate } from '../domain/week';
import { Icon } from './Icon';

export function SpendingCard({ country }: { country: Country }) {
  const receipts = useLiveQuery(loadReceipts);
  if (!receipts) return null;
  const { week } = spending(receipts, country, localDate());
  return (
    <a className="card link-card" href="#/spending">
      <Icon name="receipt" />
      <span>
        {receipts.length > 0 ? `Spent this week: ${formatMoney(week, country)}` : 'Receipts and spending'}
        <small>Photograph a receipt to save its prices</small>
      </span>
      <Icon name="next" />
    </a>
  );
}
