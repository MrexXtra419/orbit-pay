import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// Blocked and error states are solid red with white text (design checklist). Parses styles.css.
const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function tokens(): Record<string, string> {
  const root = css.match(/:root\s*\{([\s\S]*?)\n\}/)![1];
  return Object.fromEntries([...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function resolveValue(value: string): string {
  const t = tokens();
  let v = value.trim();
  for (let i = 0; i < 5; i++) {
    const m = v.match(/^var\((--[\w-]+)\)$/);
    if (!m) break;
    v = t[m[1]];
  }
  return v.toLowerCase();
}

function decl(selector: string, prop: string): string | undefined {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let found: string | undefined;
  for (const m of css.matchAll(re)) {
    const sels = m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (!sels.includes(selector)) continue;
    const d = m[2].match(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+)`));
    if (d) found = d[1].trim(); // last matching rule wins
  }
  return found && resolveValue(found);
}

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const SELECTORS = ['.banner.error', '.banner-dock .banner.error', '.next-status--bad', '.call-status--error'];

it.each(SELECTORS)('%s is solid red #A92E22 with white text', (sel) => {
  expect(decl(sel, 'background')).toBe('#a92e22');
  expect(decl(sel, 'color')).toBe('#ffffff');
});

it('links and icons inside error banners are white', () => {
  for (const sel of ['.banner.error a', '.banner.error svg', '.next-status--bad a', '.call-status--error a']) {
    expect(decl(sel, 'color')).toBe('#ffffff');
  }
});

it('white on #A92E22 is at least 4.5:1 (WCAG AA)', () => {
  const r = ratio('#ffffff', '#a92e22');
  expect(r).toBeGreaterThanOrEqual(4.5);
  expect(r).toBeCloseTo(6.77, 1);
});

it('no new colour literal is added outside :root for these rules', () => {
  for (const sel of SELECTORS) {
    const m = css.match(new RegExp(`${sel.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`));
    expect(m, sel).not.toBeNull();
    expect(m![1]).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  }
});
