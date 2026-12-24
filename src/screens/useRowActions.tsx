import { useState } from 'react';
import { isTicked, nameOf } from '../components/ListRows';
import { Toast, type ToastText } from '../components/Toast';
import { alreadyHave, takeOff, tickOff } from '../data/lists';
import type { ListLine } from '../domain/combine';
import type { Row } from '../domain/rows';
import type { Country } from '../domain/types';

/** What swiping does on both lists, and the message with "Undo" that follows. */
export function useRowActions(week: string, country: Country) {
  const [toast, setToast] = useState<ToastText | null>(null);

  const remove = async (line: ListLine) => {
    const [name] = nameOf(line, country);
    const undo = await takeOff(week, line);
    const inRecipe = line.sources.some((s) => s.kind === 'recipe');
    setToast({
      text: inRecipe ? `Left out this week: ${name}` : `Deleted: ${name}`,
      actions: [{ name: 'Undo', act: undo }],
    });
  };

  const got = async (row: Row) => {
    const undo = await tickOff(week, row);
    if (isTicked(row)) return setToast(null);
    setToast({
      text: `Ticked: ${nameOf(row.line, country)[0]}`,
      actions: [
        { name: 'I already had it', act: () => alreadyHave(week, row.line, row.need.itemKey) },
        { name: 'Undo', act: undo },
      ],
    });
  };

  return { remove, got, toast: <Toast toast={toast} close={() => setToast(null)} /> };
}
