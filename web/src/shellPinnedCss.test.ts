import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

function rule(selector: string): string {
  const re = new RegExp(`(^|\\n)${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`);
  const m = css.match(re);
  expect(m, `missing rule ${selector}`).not.toBeNull();
  return m![2];
}

it('the numbers header is pinned (sticky or fixed)', () => {
  expect(rule('.app-header')).toMatch(/position:\s*(sticky|fixed)/);
});

it('html/body never use overflow-x: hidden (it turns body into a scroll container and breaks the sticky header)', () => {
  const m = css.match(/(^|\n)html,\s*\nbody\s*\{([^}]*)\}/);
  expect(m).not.toBeNull();
  expect(m![2]).not.toMatch(/overflow(-x)?:\s*hidden/);
});
