import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function rootVars(): Record<string, string> {
  const vars: Record<string, string> = {};
  const blocks = css.match(/:root\s*\{[^}]*\}/g) ?? [];
  for (const b of blocks) {
    for (const m of b.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  }
  return vars;
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function hexVar(name: string): string {
  const v = rootVars()[name];
  expect(v, `${name} must be defined in :root`).toBeDefined();
  expect(v, `${name} must be a hex color`).toMatch(/^#[0-9a-fA-F]{6}$/);
  return v;
}

const CARD = '#ffffff';
const ELEVATED = '#F4F5FA';

describe('shared design tokens', () => {
  it.each(['ok', 'warn', 'error', 'info'])('status %s text has >= 4.5:1 on its tint, card and elevated surface', (s) => {
    const fg = hexVar(`--status-${s}-fg`);
    const bg = hexVar(`--status-${s}-bg`);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fg, CARD)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fg, ELEVATED)).toBeGreaterThanOrEqual(4.5);
  });

  it('disabled button text has >= 4.5:1 on its fill', () => {
    expect(contrast(hexVar('--disabled-fg'), hexVar('--disabled-bg'))).toBeGreaterThanOrEqual(4.5);
  });

  it('disabled buttons use the solid disabled tokens, not opacity', () => {
    const rule = css.match(/\.btn:disabled\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('var(--disabled-bg)');
    expect(rule).toContain('var(--disabled-fg)');
    expect(rule).not.toMatch(/opacity/);
  });

  it('spacing scale is 4/8/12/16/24/32 px', () => {
    const v = rootVars();
    const expected = [4, 8, 12, 16, 24, 32];
    expected.forEach((px, i) => expect(v[`--space-${i + 1}`]).toBe(`${px}px`));
  });

  it('type scale and focus ring tokens exist', () => {
    const v = rootVars();
    for (const t of ['xs', 'sm', 'md', 'base', 'lg', 'xl']) expect(v[`--text-${t}`], t).toBeDefined();
    expect(v['--text-hero']).toBeDefined();
    expect(v['--focus-ring']).toBeDefined();
  });

  it('respects prefers-reduced-motion', () => {
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('.btn has a 44px minimum touch height', () => {
    const rule = css.match(/\n\.btn\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/min-height:\s*44px/);
  });
});
