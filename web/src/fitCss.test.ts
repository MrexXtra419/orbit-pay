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

it('the header height is a CSS variable matching the pinned header (138px; 122px on phones, day 8)', () => {
  expect(rule(':root')).toMatch(/--header-h:\s*138px/);
  expect(media('(max-width: 480px)')).toMatch(/--header-h:\s*122px/);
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

it('the banner grows to fit its text: no cap, no clipping, long strings wrap', () => {
  const bad = /max-height|overflow(-x|-y)?:\s*(auto|hidden|scroll|clip)|line-clamp|text-overflow/;
  const all = media('(min-width: 1000px)');
  for (const sel of ['.banner-dock', '.banner-dock .banner']) {
    expect(rule(sel), sel).not.toMatch(bad);
  }
  expect(rule('.banner-dock', all)).not.toMatch(bad);
  expect(rule('.banner-dock .banner')).toMatch(/overflow-wrap:\s*(anywhere|break-word)/);
  expect(rule('.banner-dock')).toMatch(/position:\s*fixed/);
});

it('the call status line reserves its height so a result never moves the layout', () => {
  expect(rule('.run-card .call-status')).toMatch(/min-height:\s*\d+px/);
});

it('row descriptions clamp to one line at 400px and below', () => {
  const m = media('(max-width: 400px)');
  expect(rule('.call-desc', m)).toMatch(/-webkit-line-clamp:\s*1/);
});

it('the call name never wraps and the Run card title is not clamped (day 8: short heading, no ellipsis)', () => {
  expect(rule('.call-name')).toMatch(/white-space:\s*nowrap/);
  expect(rule('.call-name')).toMatch(/text-overflow:\s*ellipsis/);
  expect(rule('.run-card .card-title')).not.toMatch(/line-clamp/);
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

// ===== Task 4: Developer tab dark trace card + result sheet =====
it('the wire trace card is dark navy with navy-muted labels and white text', () => {
  expect(rule(':root')).toMatch(/--navy:\s*#14183F/i);
  expect(rule(':root')).toMatch(/--navy-muted:\s*#B7BCE6/i);
  const card = rule('.trace-dark');
  expect(card).toMatch(/background:\s*var\(--navy\)/);
  expect(card).toMatch(/color:\s*#ffffff/i);
  // The label rules share one grouped selector block.
  const labels = css.match(/\.trace-dark \.wire-section-title,[^{]*\{([^}]*)\}/);
  expect(labels, 'missing grouped label rule').not.toBeNull();
  expect(labels![0]).toContain('.trace-dark .wire-subhead');
  expect(labels![1]).toMatch(/color:\s*var\(--navy-muted\)/);
});

it('the result sheet sits above the bottom menu and the header', () => {
  const z = (sel: string) => Number(rule(sel).match(/z-index:\s*(\d+)/)![1]);
  expect(z('.sheet-backdrop')).toBeGreaterThan(z('.bottom-menu'));
  expect(z('.sheet-backdrop')).toBeGreaterThan(z('.app-header'));
  expect(rule('.sheet-backdrop')).toMatch(/position:\s*fixed/);
});

it('the result sheet drops its slide animation under prefers-reduced-motion', () => {
  expect(rule('.result-sheet')).toMatch(/animation:\s*sheet-up/);
  expect(media('(prefers-reduced-motion: reduce)')).toMatch(/\.result-sheet\s*\{[^}]*animation:\s*none/);
});

it('the result sheet is a centered dialog of at most 420px from 1000px up', () => {
  expect(rule('.result-sheet')).toMatch(/max-width:\s*420px/);
  const wide = media('(min-width: 1000px)');
  expect(wide).toMatch(/\.sheet-backdrop\s*\{[^}]*align-items:\s*center/);
});

it('the segmented control is 44px high', () => {
  expect(rule('.seg-btn')).toMatch(/min-height:\s*44px/);
});

it('the Home status box is never clipped or ellipsised and tightens its padding at <=400px', () => {
  for (const sel of ['.next-status', '.next-status--bad']) {
    const r = rule(sel);
    expect(r).not.toMatch(/text-overflow/);
    expect(r).not.toMatch(/line-clamp/);
    expect(r).not.toMatch(/overflow:\s*hidden/);
  }
  const m = media('(max-width: 400px)');
  expect(m).toMatch(/\.next-status\s*\{[^}]*padding:\s*8px 10px/);
  expect(m).not.toMatch(/\.next-status[^{]*\{[^}]*(text-overflow|line-clamp)/);
});

it('the stream box is a collapsed-by-default details: 44px summary, its own scrolling list', () => {
  expect(rule('.stream-box > summary')).toMatch(/min-height:\s*44px/);
  const list = rule('.stream-box .stream-list');
  expect(list).toMatch(/overflow-y:\s*auto/);
  expect(list).toMatch(/max-height:\s*\d+px/);
});

it('the stream list keeps its own scroll: base rule (outside any @media) has max-height 110px and overflow-y auto', () => {
  const m = css.match(/\n\.stream-box \.stream-list \{([^}]*)\}/);
  expect(m).not.toBeNull();
  expect(m![1]).toMatch(/max-height:\s*110px/);
  expect(m![1]).toMatch(/overflow-y:\s*auto/);
});

it('on phones the open stream list floats over the rows (absolute, above the summary) so the Run tab never grows', () => {
  const m = media('(max-width: 767px)');
  expect(m).toMatch(/\.stream-box\s*\{[^}]*position:\s*relative/);
  const open = m.match(/\.stream-box\[open\] \.stream-list\s*\{([^}]*)\}/);
  expect(open).not.toBeNull();
  expect(open![1]).toMatch(/position:\s*absolute/);
  expect(open![1]).toMatch(/bottom:\s*100%/);
});
