import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const webDir = resolve(__dirname, '..');
const notes = readFileSync(resolve(webDir, 'LANE_C_NOTES.md'), 'utf8');
const section = notes.split('## API wake-up check')[1]?.split(/\n## /)[0] ?? '';

// Every reference looks like: `web/src/file.ts:123` (`code snippet that must be on that line`)
const REF = /`(web\/[^`:]+):(\d+)` \(`([^`]+)`\)/g;

it('the API wake-up notes name the file and line that sets (or lacks) the timeout, and each reference is current', () => {
  const refs = [...section.matchAll(REF)];
  expect(refs.length).toBeGreaterThanOrEqual(5);
  const files = refs.map((r) => r[1]);
  expect(files).toContain('web/src/api.ts');
  expect(files).toContain('web/src/App.tsx');
  for (const [, file, line, snippet] of refs) {
    const text = readFileSync(resolve(webDir, '..', file), 'utf8').split('\n')[Number(line) - 1] ?? '';
    expect(text, `${file}:${line}`).toContain(snippet);
  }
});

it('the notes state that there is no timeout and give a proposal under Questions', () => {
  expect(section).toMatch(/no timeout/i);
  expect(section).toMatch(/### Questions/);
  expect(section).toMatch(/Smallest fix/i);
});
