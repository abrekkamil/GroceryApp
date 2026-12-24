/** Phones cannot draw much more than this at once, and more does not read better. */
const MOST_PIXELS = 7_000_000;
const LONGEST = 3600;

async function open(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Some phones only open their own formats through an image element.
    const image = new Image();
    image.src = URL.createObjectURL(file);
    await image.decode();
    return image;
  }
}

function blank(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
}

/** The photo at a size that reads well. */
export async function loadPhoto(file: Blob): Promise<HTMLCanvasElement> {
  const image = await open(file);
  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const scale = Math.min(LONGEST / Math.max(width, height), Math.sqrt(MOST_PIXELS / (width * height)), 2);
  const [canvas, context] = blank(Math.round(width * scale), Math.round(height * scale));
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (image instanceof HTMLImageElement) URL.revokeObjectURL(image.src);
  else image.close();
  return canvas;
}

/**
 * Evens out shadows: each point is compared with the paper around it, so grey
 * paper in a dark corner turns as white as the rest.
 */
export function flatten(photo: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = photo;
  const data = photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
  const px = data.data;
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.3 * px[i * 4]! + 0.59 * px[i * 4 + 1]! + 0.11 * px[i * 4 + 2]!;
  }

  // Sums over any rectangle in four look-ups.
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += grey[y * width + x]!;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1]! + row;
    }
  }
  const reach = Math.max(12, Math.round(Math.min(width, height) / 40));
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - reach);
    const bottom = Math.min(height, y + reach + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const sum =
        sums[bottom * (width + 1) + right]! - sums[top * (width + 1) + right]! -
        sums[bottom * (width + 1) + left]! + sums[top * (width + 1) + left]!;
      const around = sum / ((bottom - top) * (right - left));
      // 0.6 of the paper's brightness is ink, 0.95 is paper.
      const share = (grey[y * width + x]! / Math.max(around, 1) - 0.6) / 0.35;
      const value = Math.max(0, Math.min(1, share)) * 255;
      const i = (y * width + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = value;
      px[i + 3] = 255;
    }
  }
  eraseEdges(px, width, height);
  const [canvas, context] = blank(width, height);
  context.putImageData(data, 0, 0);
  return canvas;
}

/**
 * The edge of the paper would be read as letters. It is the only dark shape
 * much taller than a line of text, so that is how it is found.
 */
function eraseEdges(px: Uint8ClampedArray, width: number, height: number): void {
  const step = 2;
  const w = Math.floor(width / step);
  const h = Math.floor(height / step);
  const dark = (x: number, y: number) => px[(y * step * width + x * step) * 4]! < 140;
  const seen = new Uint8Array(w * h);
  const outside = new Uint8Array(w * h);
  const tall = Math.min(w, h) / 8;
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !dark(start % w, Math.floor(start / w))) continue;
    const shape = [start];
    seen[start] = 1;
    let top = h;
    let bottom = 0;
    for (let i = 0; i < shape.length; i++) {
      const x = shape[i]! % w;
      const y = Math.floor(shape[i]! / w);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || !dark(nx, ny)) continue;
        seen[ny * w + nx] = 1;
        shape.push(ny * w + nx);
      }
    }
    if (bottom - top > tall) for (const at of shape) outside[at] = 1;
  }

  const white = (x: number, y: number) => {
    for (let dy = -1; dy <= step; dy++) {
      for (let dx = -1; dx <= step; dx++) {
        const tx = x * step + dx;
        const ty = y * step + dy;
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const i = (ty * width + tx) * 4;
        px[i] = px[i + 1] = px[i + 2] = 255;
      }
    }
  };
  // Beyond an edge near the side there is only table.
  const side = Math.floor(w * 0.35);
  for (let y = 0; y < h; y++) {
    let left = -1;
    let right = w;
    for (let x = 0; x < w; x++) {
      if (!outside[y * w + x]) continue;
      if (x < side) left = x;
      else if (x > w - side) right = Math.min(right, x);
      else white(x, y);
    }
    for (let x = 0; x <= left; x++) white(x, y);
    for (let x = right; x < w; x++) white(x, y);
  }
}

/** How far the lines of text lean, in radians. Level lines leave the clearest gaps between them. */
export function lean(page: HTMLCanvasElement): number {
  const scale = Math.min(1, 900 / Math.max(page.width, page.height));
  const [small, context] = blank(Math.round(page.width * scale), Math.round(page.height * scale));
  context.imageSmoothingQuality = 'high';
  context.drawImage(page, 0, 0, small.width, small.height);
  const px = context.getImageData(0, 0, small.width, small.height).data;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < small.width * small.height; i++) {
    if (px[i * 4]! < 150) {
      xs.push((i % small.width) - small.width / 2);
      ys.push(Math.floor(i / small.width));
    }
  }
  let best = 0;
  let most = 0;
  for (let degrees = -8; degrees <= 8; degrees += 0.25) {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Float64Array(small.height * 2);
    for (let i = 0; i < xs.length; i++) {
      const row = Math.round(ys[i]! - xs[i]! * slope + small.height / 2);
      if (row >= 0 && row < rows.length) rows[row]!++;
    }
    let sharp = 0;
    for (let i = 1; i < rows.length; i++) sharp += (rows[i]! - rows[i - 1]!) ** 2;
    if (sharp > most) {
      most = sharp;
      best = degrees;
    }
  }
  return (best * Math.PI) / 180;
}

export function level(from: HTMLCanvasElement, radians: number): HTMLCanvasElement {
  if (Math.abs(radians) < 0.004) return from;
  const [canvas, context] = blank(from.width, from.height);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(-radians);
  context.drawImage(from, -canvas.width / 2, -canvas.height / 2);
  return canvas;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A piece of a picture, larger, with some white around it. */
export function enlarge(from: HTMLCanvasElement, box: Box, scale: number): HTMLCanvasElement {
  const edge = 12;
  const width = Math.max(1, Math.round((box.x1 - box.x0) * scale));
  const height = Math.max(1, Math.round((box.y1 - box.y0) * scale));
  const [canvas, context] = blank(width + 2 * edge, height + 2 * edge);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, edge, edge, width, height);
  return canvas;
}

/** A strip of the photo as a small picture, kept only while the receipt is being checked. */
export function strip(photo: HTMLCanvasElement, box: Box): string {
  const across = box.x1 - box.x0;
  const scale = Math.min(1, 700 / across);
  const pad = (box.y1 - box.y0) * 0.45;
  const top = Math.max(0, box.y0 - pad);
  const [canvas, context] = blank(Math.round(across * scale), Math.round((box.y1 - box.y0 + 2 * pad) * scale));
  context.drawImage(photo, box.x0, top, across, box.y1 - box.y0 + 2 * pad, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}
