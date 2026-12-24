import { useEffect, useState } from 'react';
import { canShare, me, type Me } from '../data/cloud';
import { openedSpace } from '../data/db';
import { loadPeople } from '../data/live';
import { listsHere } from '../data/space';
import { switchTo } from '../data/switching';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { YourLists } from './YourLists';

/** The name of the list that is open, above every screen. Tap it for the others. */
export function ListSwitcher() {
  const [open, setOpen] = useState(false);
  if (!canShare || listsHere().length === 0) return null;
  const name = openedSpace?.name ?? 'This phone only';
  return (
    <>
      <button type="button" className="switcher" aria-label={`List: ${name}. Change list`} onClick={() => setOpen(true)}>
        <span>{name}</span>
        <Icon name="next" />
      </button>
      {open && <Lists close={() => setOpen(false)} />}
    </>
  );
}

function Lists({ close }: { close: () => void }) {
  const [who, setWho] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Without a signal the lists on this phone can still be opened.
    me().then((m) => (setWho(m), m ? loadPeople() : undefined)).catch(() => undefined);
  }, []);
  return (
    <Sheet title="Your lists" close={close}>
      <YourLists
        me={who?.id}
        busy={busy}
        open={async (list) => {
          setBusy(true);
          // Stay on the same screen when it is about the whole list.
          const { hash } = window.location;
          if (!(await switchTo(list, 'nothing', hash))) setBusy(false);
        }}
      />
      <a className="button wide" href="#/sharing">
        <Icon name="plus" /> New list, or invite someone
      </a>
    </Sheet>
  );
}
