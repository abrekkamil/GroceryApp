import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/** A panel that slides up from the bottom, within reach of a thumb. */
export function Sheet(props: {
  title: ReactNode;
  close: () => void;
  children: ReactNode;
  /** Changes when the sheet shows something else, which starts again at the top. */
  page?: string;
  /** Keeps its height while the content grows and shrinks, as it does during a search. */
  tall?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    // Start on the title, or on the field the user came to fill in.
    d.querySelector<HTMLElement>('[data-first], h2')?.focus();
    d.querySelector<HTMLElement>('[data-first]')?.focus();
  }, [props.page]);

  return (
    <dialog
      ref={dialog}
      className={props.tall ? 'sheet tall' : 'sheet'}
      aria-labelledby={id}
      onClose={props.close}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id={id} tabIndex={-1}>{props.title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {props.children}
      </div>
    </dialog>
  );
}
