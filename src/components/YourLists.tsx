import { useLiveQuery } from 'dexie-react-hooks';
import type { Household } from '../data/cloud';
import { openedSpace } from '../data/db';
import { hasOwnData } from '../data/household';
import { useSharing } from '../data/live';
import { listsHere, type Space } from '../data/space';
import { Icon } from './Icon';

/** Every list of the account, and the phone's own when there is something on it. Tap one to open it. */
export function YourLists(props: { me: string | undefined; busy: boolean; open: (list: Space | null) => void }) {
  const { me, busy, open } = props;
  const { lists } = useSharing();
  const own = useLiveQuery(hasOwnData);
  const here = listsHere();
  // Without a signal, those on the phone are the ones that can be opened.
  const all: (Space & Partial<Household>)[] = [...(lists ?? []), ...here.filter((h) => !lists?.some((l) => l.id === h.id))];

  const row = (list: Space | null, title: string, about: string) => {
    const current = (list?.id ?? null) === (openedSpace?.id ?? null);
    return (
      <li key={list?.id ?? 'own'}>
        <button
          type="button"
          className="list-row"
          aria-current={current ? 'true' : undefined}
          disabled={busy}
          onClick={() => !current && open(list && { id: list.id, name: list.name })}
        >
          <span className="tile" data-aisle={list ? 'fruit-veg' : 'other'}>
            <Icon name={list ? 'list' : 'home'} />
          </span>
          <span className="row-text">
            <span className="name">{title}</span>
            <span className="from">{about}</span>
          </span>
          {current ? <Icon name="tick" /> : <Icon name="next" />}
        </button>
      </li>
    );
  };
  const others = ({ members }: Partial<Household>) =>
    members === undefined
      ? 'On this phone'
      : members.length < 2
        ? 'Only you'
        : `With ${members.filter((m) => m.id !== me).map((m) => m.name).join(', ')}`;

  return (
    <ul className="list-rows">
      {all.map((list) => row(list, list.name, others(list)))}
      {(own || !openedSpace) && row(null, 'This phone only', 'Not in your account')}
    </ul>
  );
}
