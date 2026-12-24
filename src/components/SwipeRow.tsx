import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface Swipe {
  icon: IconName;
  text: string;
  act: () => unknown;
}

type Side = 'right' | 'left';

/** How far a finger moves before it is a swipe and not a tap or a scroll. */
const SLOP = 10;
/** How long the row takes to slide, as in `.swipe > .row`. */
const SLIDE = 180;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * A list row that can be dragged sideways. Dragging says what will happen, and
 * letting go before that point does nothing. The same actions must also be
 * somewhere on a button, for people who cannot swipe.
 */
export function SwipeRow(props: { className?: string; right: Swipe; left: Swipe; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  /** The click that ends a drag must not open or tick the item. */
  const dragged = useRef(false);
  const [side, setSide] = useState<Side | null>(null);
  const [ready, setReady] = useState(false);

  const slide = (to: string, smooth = true) => {
    if (!row.current) return;
    row.current.style.transition = smooth ? '' : 'none';
    row.current.style.transform = to;
  };
  const settle = async () => {
    slide('');
    await wait(SLIDE);
    if (start.current?.dragging) return;
    setSide(null);
    setReady(false);
  };

  const isFar = (x: number) => Math.abs(x) >= Math.min(110, (row.current?.offsetWidth ?? 0) * 0.3);

  const down = (e: PointerEvent) => {
    dragged.current = false;
    if (e.isPrimary && e.button === 0) start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
  };
  const move = (e: PointerEvent) => {
    const from = start.current;
    if (!from || from.id !== e.pointerId) return;
    const x = e.clientX - from.x;
    const y = e.clientY - from.y;
    if (!from.dragging) {
      if (Math.max(Math.abs(x), Math.abs(y)) < SLOP) return;
      if (Math.abs(x) < Math.abs(y) * 1.5) {
        start.current = null;
        return;
      }
      from.dragging = true;
      dragged.current = true;
      row.current?.setPointerCapture(e.pointerId);
    }
    slide(`translateX(${x}px)`, false);
    setSide(x > 0 ? 'right' : 'left');
    setReady(isFar(x));
  };
  const up = async (e: PointerEvent) => {
    const from = start.current;
    start.current = null;
    if (!from?.dragging) return;
    // From the finger itself: after a quick swipe the screen may still be one step behind.
    const x = e.clientX - from.x;
    if (isFar(x) && x < 0) {
      slide('translateX(-100%)');
      await wait(SLIDE);
      await props.left.act();
      // It stays out of sight until the list has let go of it.
      await wait(1000);
    } else if (isFar(x)) props.right.act();
    await settle();
  };
  /** The phone took over, to scroll the page or to go back. */
  const cancel = () => {
    const from = start.current;
    start.current = null;
    if (from?.dragging) void settle();
  };

  const action = side && props[side];
  return (
    <li className="swipe" data-side={side}>
      {action && (
        <span className={ready ? 'swipe-under ready' : 'swipe-under'} aria-hidden="true">
          <Icon name={action.icon} /> {action.text}
        </span>
      )}
      <div
        ref={row}
        className={props.className ? `row ${props.className}` : 'row'}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => void up(e)}
        onPointerCancel={cancel}
        onClickCapture={(e) => {
          if (!dragged.current || e.detail === 0) return;
          dragged.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {props.children}
      </div>
    </li>
  );
}
