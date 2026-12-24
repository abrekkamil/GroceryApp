import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AISLES, INGREDIENTS } from '../src/domain/ingredients';
import { nameKey } from '../src/domain/match';
import { matcher } from './helpers';

describe('the ingredient list', () => {
  it('covers a normal weekly shop, not only recipes', () => {
    expect(INGREDIENTS.length).toBeGreaterThanOrEqual(300);
    const known = (name: string) => matcher.match(name).ingredient?.id;
    // The products in the owner's own list on 24 December 2026
    expect(['Acqua naturale', 'Mele', 'Mandarini', 'Arance', 'Tisane', 'Talco', 'Paprica'].map(known)).toEqual([
      'still-water', 'apple', 'mandarin', 'orange', 'herbal-tea', 'talc', 'paprika',
    ]);
  });

  it('gives every item a unique id, both names and a known aisle', () => {
    expect(new Set(INGREDIENTS.map((i) => i.id)).size).toBe(INGREDIENTS.length);
    const aisles = new Set(AISLES.map((a) => a.id));
    for (const i of INGREDIENTS) {
      expect(i.en, i.id).toBeTruthy();
      expect(i.it, i.id).toBeTruthy();
      expect(aisles.has(i.aisle), i.id).toBe(true);
    }
  });

  it('never gives one name to two ingredients', () => {
    const owners = new Map<string, string>();
    for (const i of INGREDIENTS) {
      for (const name of [i.en, i.it, ...i.names]) {
        const key = nameKey(name);
        const owner = owners.get(key);
        expect(owner === undefined || owner === i.id, `"${name}": ${owner} and ${i.id}`).toBe(true);
        owners.set(key, i.id);
      }
    }
  });

  it('finds every ingredient by each of its own names', () => {
    for (const i of INGREDIENTS) {
      for (const name of [i.en, i.it, ...i.names]) {
        expect(matcher.match(name).ingredient?.id, name).toBe(i.id);
      }
    }
  });
});

describe('interface wording', () => {
  it('has no em dashes in the app source', () => {
    const files = readdirSync('src', { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && /\.(tsx?|css|html)$/.test(f.name))
      .map((f) => join(f.parentPath, f.name));
    const bad = [...files, 'index.html'].filter((f) => readFileSync(f, 'utf8').includes('\u2014'));
    expect(bad).toEqual([]);
  });
});
