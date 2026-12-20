import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// CSS-text pins (jsdom cannot measure layout): stacked ledger rows, Revoke outline, caps ruler.
const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function rule(selector: string): string {
  const esc = selector.replace(/[.\-]/g, '\\$&');
  const all = [...css.matchAll(new RegExp(`(^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))];
  expect(all.length, `missing rule ${selector}`).toBeGreaterThan(0);
  return all.map((m) => m[2]).join('\n');
}

it('the old ledger table CSS is gone', () => {
  expect(css).not.toMatch(/\.ledger-table/);
  expect(css).not.toMatch(/\.ledger-wrap/);
});

it('stacked ledger rows are at least 56px tall', () => {
  expect(rule('.ledger-row-main')).toMatch(/min-height:\s*56px/);
});

it('payer links and copy buttons in a row keep a 44px tap area', () => {
  expect(rule('.ledger-row-meta .short-id a')).toMatch(/min-height:\s*44px/);
});

it('no sideways scroll: rows can shrink and the hash breaks', () => {
  expect(rule('.ledger-row')).toMatch(/min-width:\s*0/);
  expect(rule('.ledger-row-main')).toMatch(/min-width:\s*0/);
  expect(rule('.ledger-hash')).toMatch(/word-break:\s*break-all/);
});

it('on phones the list is the only scroll region of the tab', () => {
  const start = css.indexOf('/* ledger-list scroll */');
  expect(start).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, start + 600);
  expect(block).toMatch(/@media \(max-width: 767px\)/);
  expect(block).toMatch(/\.ledger-list\s*\{[^}]*overflow-y:\s*auto/);
  expect(block).toMatch(/max-height:\s*calc\([^)]*var\(--header-h\)[^)]*var\(--nav-h\)/);
});

it('Revoke is a red outline: bad-color text and border on a transparent background', () => {
  const r = rule('.btn-danger-outline');
  expect(r).toMatch(/color:\s*var\(--bad\)/);
  expect(r).toMatch(/border-color:\s*var\(--bad\)/);
  expect(r).toMatch(/background:\s*transparent/);
});

it('the ruler uses ok colors for Allowed and bad colors for Blocked', () => {
  expect(rule('.ruler-allowed')).toMatch(/var\(--ok/);
  expect(rule('.ruler-blocked')).toMatch(/var\(--bad/);
});

it('cap inputs are at least 44px tall', () => {
  expect(rule('.caps-card .field input')).toMatch(/min-height:\s*44px/);
});

it('the keyboard focus rule covers links, buttons and the copy button', () => {
  const r = css.match(/a:focus-visible,[^{]*\{/);
  expect(r).not.toBeNull();
  expect(r![0]).toContain('.copy-btn:focus-visible');
  expect(r![0]).toContain('button:focus-visible');
});

it('ledger rows never shrink in the scrolling list and anchor their hidden helpers', () => {
  const r = rule('.ledger-row');
  expect(r).toMatch(/flex:\s*none/);
  expect(r).toMatch(/position:\s*relative/);
});

it('the bottom menu height token matches the measured 61px', () => {
  expect(rule(':root')).toMatch(/--nav-h:\s*61px/);
});

it('caps inputs stay in two columns and the replay result is one ellipsized line', () => {
  expect(rule('.caps-card .field-grid')).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/);
  const t = rule('.replay-text');
  expect(t).toMatch(/white-space:\s*nowrap/);
  expect(t).toMatch(/text-overflow:\s*ellipsis/);
  expect(rule('.replay-result')).toMatch(/flex-wrap:\s*nowrap/);
});

it('secondary text sits in a collapsed Details control with a 44px target', () => {
  expect(rule('.more-details summary')).toMatch(/min-height:\s*44px/);
});

it('the Copy button next to the challenge id never wraps ("Cop / y" on phones)', () => {
  const r = rule('.ledger-challenge .copy-btn');
  expect(r).toMatch(/white-space:\s*nowrap/);
  expect(r).toMatch(/flex:\s*none/);
});
