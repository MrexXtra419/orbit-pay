import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// jsdom cannot measure layout, so these pin the CSS text that keeps each tab
// inside 360x800 / 390x800 without page scroll (measured in headless Chrome).
const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function rule(selector: string, from = css): string {
  const esc = selector.replace(/[.\-]/g, '\\$&');
  const all = [...from.matchAll(new RegExp(`(^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))];
  expect(all.length, `missing rule ${selector}`).toBeGreaterThan(0);
  return all.map((m) => m[2]).join('\n');
}
// Every block of the given @media query, joined.
function media(query: string): string {
  const parts: string[] = [];
  let from = 0;
  for (;;) {
    const start = css.indexOf(`@media ${query} {`, from);
    if (start === -1) break;
    const rest = css.slice(start);
    const end = rest.search(/\n\}\n/);
    parts.push(rest.slice(0, end === -1 ? undefined : end));
    from = start + 1;
  }
  expect(parts.length, `missing @media ${query}`).toBeGreaterThan(0);
  return parts.join('\n');
}

it('the header height is a CSS variable matching the pinned header (138px)', () => {
  expect(rule(':root')).toMatch(/--header-h:\s*138px/);
});

it('success/error banners live in a fixed overlay under the header, not in the flow', () => {
  const dock = rule('.banner-dock');
  expect(dock).toMatch(/position:\s*fixed/);
  expect(dock).toMatch(/top:\s*var\(--header-h\)/);
  expect(dock).toMatch(/max-width:\s*640px/);
  expect(dock).toMatch(/z-index:\s*(\d+)/);
  const z = Number(dock.match(/z-index:\s*(\d+)/)![1]);
  const headerZ = Number(rule('.app-header').match(/z-index:\s*(\d+)/)![1]);
  expect(z).toBeLessThan(headerZ);
});

it('the call status line reserves its height so a result never moves the layout', () => {
  expect(rule('.run-card .call-status')).toMatch(/min-height:\s*\d+px/);
});

it('row descriptions clamp to one line at 400px and below', () => {
  const m = media('(max-width: 400px)');
  expect(rule('.call-desc', m)).toMatch(/-webkit-line-clamp:\s*1/);
});

it('the call name never wraps and the Run card title is clamped', () => {
  expect(rule('.call-name')).toMatch(/white-space:\s*nowrap/);
  expect(rule('.call-name')).toMatch(/text-overflow:\s*ellipsis/);
  expect(rule('.run-card .card-title')).toMatch(/line-clamp:\s*2/);
});

it('the wallet address link has a 44px tap area', () => {
  const r = rule('.wallet-row .short-id a');
  expect(r).toMatch(/min-height:\s*44px/);
  expect(r).toMatch(/inline-flex/);
});

it('at 1000px and up the latest receipt is one non-wrapping row', () => {
  const m = media('(min-width: 1000px)');
  const r = rule('.latest-receipt', m);
  expect(r).toMatch(/display:\s*flex/);
  expect(r).toMatch(/flex-wrap:\s*nowrap/);
  expect(r).toMatch(/justify-content:\s*space-between/);
});
