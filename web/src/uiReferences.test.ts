import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const notes = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'LANE_C_NOTES.md'), 'utf8');
const start = notes.indexOf('## UI references (day 5)');
const end = notes.indexOf('\n## ', start + 5);
const section = start === -1 ? '' : notes.slice(start, end === -1 ? undefined : end);

it('lists the three UI reference products with their patterns, not confirmed on Mobbin', () => {
  expect(start).toBeGreaterThan(-1);
  for (const product of ['Stripe Dashboard', 'Ramp', 'Phantom']) {
    expect(section, product).toContain('**' + product + ':**');
  }
  expect(section).toMatch(/not confirmed on Mobbin/i);
  expect(section).toMatch(/No brand, text, icon, palette or layout is copied/);
});

it('every reference line names the element that uses the pattern', () => {
  const lines = section.split('\n').filter((l) => l.startsWith('* **'));
  expect(lines).toHaveLength(3);
  for (const l of lines) expect(l).toContain('->');
});
