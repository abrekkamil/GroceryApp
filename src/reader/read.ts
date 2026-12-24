import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import italian from '@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz?url';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import core from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import worker from 'tesseract.js/dist/worker.min.js?url';
import type { ReceiptRow } from '../domain/receipt';
import type { Country } from '../domain/types';
import { enlarge, flatten, lean, level, loadPhoto, strip, type Box } from './photo';

export interface PhotoRow extends ReceiptRow {
  /** That line of the photo, as a small picture. */
  picture: string;
}

/** Marks at the end of a line, such as a tax letter or a crease, that would hide the price. */
const withoutSpecks = (text: string) => text.trimEnd().replace(/(\d.*?)(?:\s+[^\d\s]{1,2})+$/, '$1').replace(/^[^\p{L}\d£€-]{1,2}\s+/u, '');

const absolute = (url: string) => new URL(url, window.location.href).href;

/**
 * Reads a receipt on the phone itself. The photo is never sent anywhere, and is
 * dropped as soon as it has been read. Every price is read a second time from an
 * enlarged piece of the photo, because a wrong digit still looks like a price.
 */
export async function readPhoto(
  file: Blob,
  country: Country,
  progress: (share: number) => void,
): Promise<PhotoRow[]> {
  const language = country === 'IT' ? { code: 'ita', url: italian } : { code: 'eng', url: english };
  const taken = await loadPhoto(file);
  const flat = flatten(taken);
  const angle = lean(flat);
  const [photo, page] = [level(taken, angle), level(flat, angle)];
  let second = false;
  // The library never answers when it fails to start, so its error handler has to.
  const reader = await new Promise<Worker>((resolve, reject) => {
    createWorker(language.code, OEM.LSTM_ONLY, {
      workerPath: absolute(worker),
      corePath: absolute(core),
      // It adds "/ita.traineddata.gz" itself.
      langPath: absolute(language.url).replace(/\/[^/]*$/, ''),
      workerBlobURL: false,
      cacheMethod: 'none',
      logger: (m) => {
        if (!second && m.status === 'recognizing text') progress(m.progress * 0.6);
      },
      errorHandler: (e: unknown) => reject(new Error(String(e))),
    }).then(resolve, reject);
  });
  try {
    await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    const { data: result } = await reader.recognize(page, {}, { text: true, blocks: true });
    const lines = (result.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

    const left = Math.min(...lines.map((l) => l.bbox.x0)) - 20;
    const right = Math.max(...lines.map((l) => l.bbox.x1)) + 20;
    second = true;
    await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789,.-£€' });
    const rows: PhotoRow[] = [];
    for (const [n, line] of lines.entries()) {
      const text = withoutSpecks(line.text);
      const again: string[] = [];
      const last = line.words.findLast((w) => /\d/.test(w.text));
      if (last && line.words.length > 1 && text.endsWith(withoutSpecks(last.text))) {
        const tall = line.bbox.y1 - line.bbox.y0;
        const box: Box = { x0: last.bbox.x0 - tall * 0.2, y0: last.bbox.y0 - 3, x1: last.bbox.x1 + tall * 0.2, y1: last.bbox.y1 + 3 };
        const { data: price } = await reader.recognize(enlarge(page, box, 48 / Math.max(tall, 12)));
        if (price.text.trim()) again.push(price.text.trim());
      }
      rows.push({ text, again, picture: strip(photo, { ...line.bbox, x0: Math.max(0, left), x1: Math.min(photo.width, right) }) });
      progress(0.6 + (0.4 * (n + 1)) / lines.length);
    }
    return rows;
  } finally {
    await reader.terminate();
  }
}
