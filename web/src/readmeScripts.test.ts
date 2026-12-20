import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const webDir = resolve(__dirname, '..');
const readme = readFileSync(resolve(webDir, 'README.md'), 'utf8');
const webScripts = JSON.parse(readFileSync(resolve(webDir, 'package.json'), 'utf8')).scripts as Record<string, string>;
const rootScripts = JSON.parse(readFileSync(resolve(webDir, '..', 'package.json'), 'utf8')).scripts as Record<string, string>;

// Matches: npm run X, npm test, and the same with `-w web` / `--workspace=web` / `--workspace web`.
// `npm ci` and `npm install` are not scripts and are not matched.
const COMMAND = /\bnpm\s+((?:-w\s+web|--workspace(?:=|\s+)web)\s+)?(?:run\s+([\w:.-]+)|(test))(?![\w:.-])/g;

function parse() {
  return [...readme.matchAll(COMMAND)].map((m) => ({
    text: m[0],
    inWeb: Boolean(m[1]),
    script: m[2] ?? m[3],
  }));
}

it('web/README.md names at least 4 npm script commands (an empty parse cannot pass)', () => {
  expect(parse().length).toBeGreaterThanOrEqual(4);
});

it('every npm script the README names exists in the package.json it targets', () => {
  for (const cmd of parse()) {
    const scripts = cmd.inWeb ? webScripts : rootScripts;
    expect(Object.keys(scripts), `"${cmd.text}" in web/README.md`).toContain(cmd.script);
  }
});

it('README documents VITE_API_BASE_URL and the Node version pinned in web/.nvmrc', () => {
  expect(readme).toContain('VITE_API_BASE_URL');
  const node = readFileSync(resolve(webDir, '.nvmrc'), 'utf8').trim();
  expect(readme).toMatch(new RegExp(`Node(?:\\.js)?\\s+${node}\\b`));
});
