import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// jsdom cannot lay out, so these pin the CSS text of the 1000px+ desktop layout
// (measured in headless Chrome at 1000x800, 1280x840 and 1280x600).
const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function desktop(): string {
  const parts: string[] = [];
  let from = 0;
  for (;;) {
    const start = css.indexOf('@media (min-width: 1000px) {', from);
    if (start === -1) break;
    const rest = css.slice(start);
    const end = rest.search(/\n\}\n/);
    parts.push(rest.slice(0, end === -1 ? undefined : end));
    from = start + 1;
  }
  return parts.join('\n');
}
const wide = desktop();
function rule(selector: string): string {
  const esc = selector.replace(/[.\-]/g, '\\$&');
  const all = [...wide.matchAll(new RegExp(`(^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))];
  expect(all.length, `missing desktop rule ${selector}`).toBeGreaterThan(0);
  return all.map((m) => m[2]).join('\n');
}

it('three columns at 1fr 1.25fr 1fr, 16px gap, content at most 1280px and centered', () => {
  const r = rule('.desk-cols');
  expect(r).toMatch(/display:\s*grid/);
  expect(r).toMatch(/grid-template-columns:\s*1fr 1\.25fr 1fr/);
  expect(r).toMatch(/gap:\s*16px/);
  expect(r).toMatch(/max-width:\s*1280px/);
  expect(r).toMatch(/margin:\s*0 auto/);
});

it('each column scrolls inside itself and the page does not scroll', () => {
  expect(rule('.desk-col')).toMatch(/overflow-y:\s*auto/);
  expect(rule('.desk-col')).toMatch(/min-width:\s*0/);
  const shell = rule('.app-shell--desktop');
  expect(shell).toMatch(/height:\s*100dvh/);
  expect(shell).toMatch(/overflow:\s*hidden/);
});

it('the numbers bar stays sticky with a 72px ring and the four stats in one row', () => {
  expect(rule('.app-header')).toMatch(/position:\s*sticky/);
  expect(rule('.ring')).toMatch(/width:\s*72px/);
  expect(rule('.ring')).toMatch(/height:\s*72px/);
  expect(rule('.ring svg')).toMatch(/width:\s*72px/);
  expect(rule('.stat-grid')).toMatch(/grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
});

it('the bottom menu is hidden from 1000px up', () => {
  expect(rule('.bottom-menu')).toMatch(/display:\s*none/);
});

it('the column switch has two segments and 44px tap targets', () => {
  expect(css).toMatch(/\.seg--two\s*\{[^}]*repeat\(2,/);
  expect(css).toMatch(/\.seg-btn\s*\{[^}]*min-height:\s*44px/);
});

it('the banner dock is positioned under the bar via --header-h', () => {
  expect(rule('.app-shell--desktop')).toMatch(/--header-h:\s*\d+px/);
});
