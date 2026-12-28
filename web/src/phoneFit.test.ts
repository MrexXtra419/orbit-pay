import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// Day 8, task 3 (phone fit). jsdom cannot measure layout, so these pin the CSS
// text behind the measured fit (headless Chrome at 360x740, 390x800, 768x1024).
const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function bodies(selector: string, from = css): string[] {
  const esc = selector.replace(/[.\-[\]="]/g, '\\$&');
  return [...from.matchAll(new RegExp(`(^|\\n)\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[2]);
}
function rule(selector: string, from = css): string {
  const all = bodies(selector, from);
  expect(all.length, `missing rule ${selector}`).toBeGreaterThan(0);
  return all.join('\n');
}
function media(query: string): string {
  const parts: string[] = [];
  let at = 0;
  for (;;) {
    const start = css.indexOf(`@media ${query} {`, at);
    if (start === -1) break;
    const rest = css.slice(start);
    const end = rest.search(/\r?\n\}\r?\n/);
    parts.push(rest.slice(0, end === -1 ? undefined : end));
    at = start + 1;
  }
  expect(parts.length, `missing @media ${query}`).toBeGreaterThan(0);
  return parts.join('\n');
}
const px = (text: string, prop: string): number[] =>
  [...text.matchAll(new RegExp(`(?:^|[;\\s{])${prop}:\\s*(\\d+(?:\\.\\d+)?)px`, 'g'))].map((m) => Number(m[1]));

it('the page content has 20px side padding at every phone width, and no phone rule shrinks it', () => {
  const base = rule('.app-scroll');
  expect(base).toMatch(/padding:\s*12px 20px /);
  const phone = media('(max-width: 480px)');
  for (const body of bodies('.app-scroll', phone)) {
    expect(body).not.toMatch(/padding-(left|right):\s*(?!20px)/);
  }
  // Header text lines up with the content below it.
  expect(rule('.app-header')).toMatch(/padding:\s*10px 20px 12px/);
  for (const body of bodies('.app-header', phone)) {
    expect(body).not.toMatch(/padding-(left|right):\s*(?!20px)/);
  }
});

it('the banner dock sits below the pinned header, under the bottom menu, and lines up with the 20px content edge', () => {
  const dock = rule('.banner-dock');
  expect(dock).toMatch(/top:\s*var\(--header-h\)/);
  expect(dock).toMatch(/left:\s*20px/);
  expect(dock).toMatch(/right:\s*20px/);
  const z = (sel: string) => Number(rule(sel).match(/z-index:\s*(\d+)/)![1]);
  expect(z('.banner-dock')).toBeLessThan(z('.app-header'));
  expect(z('.banner-dock')).toBeLessThan(z('.bottom-menu'));
  // The phone header is shorter than the 138px default; the dock follows it.
  const phoneHeader = media('(max-width: 480px)').match(/--header-h:\s*(\d+)px/);
  expect(phoneHeader, 'phone --header-h').not.toBeNull();
  expect(Number(phoneHeader![1])).toBeLessThanOrEqual(138);
});

it('the banner dismiss button is a 44x44 tap target with a visible focus ring', () => {
  const r = rule('.banner-dismiss');
  expect(r).toMatch(/min-width:\s*44px/);
  expect(r).toMatch(/min-height:\s*44px/);
  expect(css).toMatch(/\.banner-dismiss:focus-visible\s*\{[^}]*outline:/);
});

it('no phone rule gives a content element a fixed width over 320px', () => {
  for (const q of ['(max-width: 480px)', '(max-width: 400px)', '(max-width: 767px)']) {
    const m = media(q);
    for (const [, sel, body] of m.matchAll(/\n\s*([^@{}\n][^{}]*)\{([^}]*)\}/g)) {
      for (const w of px(body, 'width')) {
        expect(w, `${sel.trim()} in ${q}`).toBeLessThanOrEqual(320);
      }
    }
  }
});

it('interactive classes keep a 44px minimum height', () => {
  for (const sel of ['.run-btn', '.banner-dismiss', '.seg-btn']) {
    expect(rule(sel), sel).toMatch(/min-height:\s*44px/);
  }
  expect(Math.max(...px(rule('.menu-tab'), 'min-height'))).toBeGreaterThanOrEqual(44);
});

it('Run call descriptions are 14px (not 12px) on phones', () => {
  expect(rule('.call-desc')).toMatch(/font-size:\s*var\(--text-md\)/);
});

it('the Activity list scrolls inside its card on tablet widths instead of growing the page', () => {
  const m = media('(min-width: 768px) and (max-width: 999px)');
  expect(m).toMatch(/\.ledger-list\s*\{[^}]*max-height:\s*calc\([^)]*var\(--header-h\)/);
  expect(m).toMatch(/\.ledger-list\s*\{[^}]*overflow-y:\s*auto/);
});

it('the Run options and status block is tight enough on 360px phones for the waking state to fit 740px, without a font under 12px', () => {
  const phone = media('(max-width: 400px)');
  expect(rule('.audit-options-title', phone)).toMatch(/line-height:\s*1\.2\b/);
  expect(rule('.audit-options .field-label', phone)).toMatch(/margin-bottom:\s*0/);
  expect(rule('.audit-options .field', phone)).toMatch(/gap:\s*2px/);
  expect(rule('.run-card .call-status', phone)).toMatch(/margin-top:\s*4px/);
  for (const size of px(phone, 'font-size')) expect(size).toBeGreaterThanOrEqual(12);
});

it('the offline notice leaves a 8px gap (not 16px) on 360px phones so Home still fits 740px', () => {
  expect(rule('.banner.offline', media('(max-width: 400px)'))).toMatch(/margin-bottom:\s*8px/);
});
