import { useEffect } from 'react';

export interface ToastText {
  text: string;
  actions: { name: string; act: () => Promise<void> }[];
}

/** Says what just happened, with a way back, for a few seconds. */
export function Toast({ toast, close }: { toast: ToastText | null; close: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(close, 8000);
    return () => clearTimeout(timer);
  }, [toast]); // Only a new message starts the time again.

  return (
    <div role="status">
      {toast && (
        <div className="toast">
          <span>{toast.text}</span>
          <span className="toast-actions">
            {toast.actions.map(({ name, act }) => (
              <button
                key={name}
                className="button small"
                type="button"
                onClick={() => {
                  close();
                  void act();
                }}
              >
                {name}
              </button>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
