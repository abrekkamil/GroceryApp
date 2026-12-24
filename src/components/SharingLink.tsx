import { useSharing } from '../data/live';
import { openedSpace as space } from '../data/db';
import { Icon } from './Icon';

/** Shows that the list is shared, with a dot while something needs attention or is waiting for a signal. */
export function SharingLink() {
  const { state, waiting } = useSharing();
  const trouble = space && (state === 'signed-out' || state === 'removed' || state === 'error');
  const late = space && state === 'no-signal' && waiting > 0;
  const about = trouble ? ', needs your attention' : late ? `, ${waiting} waiting for a signal` : '';
  return (
    <a
      className={trouble || late ? 'icon-button dot' : 'icon-button'}
      href="#/sharing"
      aria-label={space ? `Shared list: ${space.name}${about}` : 'Share this list'}
    >
      <Icon name="people" />
    </a>
  );
}
