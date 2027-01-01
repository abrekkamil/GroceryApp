import { copyFileSync } from 'node:fs';

/** The published prices change every week, so the tests have a copy that stays the same. */
export default function setup() {
  copyFileSync('tests/fixtures/unicoop-firenze.json', 'dist-e2e/prices/unicoop-firenze.json');
}
