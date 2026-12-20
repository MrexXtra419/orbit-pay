import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function mediaBlock(query: string): string {
  const start = css.indexOf(`@media ${query}`);
  expect(start, `missing @media ${query}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error('unterminated media block');
}

it('under 768px the ledger rows become stacked cards using the data-label', () => {
  const block = mediaBlock('(max-width: 767px)');
  expect(block).toMatch(/\.ledger-table[^{}]*td[^{}]*\{[^}]*display:\s*block/);
  expect(block).toMatch(/\.ledger-table[^{}]*tr[^{}]*\{[^}]*display:\s*block/);
  expect(block).toMatch(/td::before\s*\{[^}]*content:\s*attr\(data-label\)/);
});

it('the header row is hidden visually but not with display:none', () => {
  const block = mediaBlock('(max-width: 767px)');
  const thead = block.match(/\.ledger-table thead\s*\{([^}]*)\}/);
  expect(thead).not.toBeNull();
  expect(thead![1]).not.toMatch(/display:\s*none/);
  expect(thead![1]).toMatch(/position:\s*absolute/);
  expect(thead![1]).toMatch(/clip:\s*rect\(0,\s*0,\s*0,\s*0\)/);
});

it('the ledger wrapper needs no horizontal scroll in the stacked layout', () => {
  expect(mediaBlock('(max-width: 767px)')).toMatch(/\.ledger-wrap\s*\{[^}]*overflow-x:\s*visible/);
});

it('the keyboard focus rule covers the copy button', () => {
  const rule = css.match(/a:focus-visible,[^{]*\{/);
  expect(rule).not.toBeNull();
  expect(rule![0]).toContain('.copy-btn:focus-visible');
  expect(rule![0]).toContain('button:focus-visible');
});
