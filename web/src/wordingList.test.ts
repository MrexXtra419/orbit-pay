import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const webDir = resolve(__dirname, '..');
// Whole-word mainnet/audit/audits/auditor/auditing outside code identifiers.
const WORDING = /(mainnet|audits?|auditor|auditing)/i;
const BOUNDED = /(?<![\w.\-/])(mainnet|audits?|auditor|auditing)(?![\w\-/?]|\.\w)/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(ts|tsx)$/.test(full) && !/\.test\.(ts|tsx)$/.test(full) ? [full] : [];
  });
}

function grepWebWording() {
  const all = [...files(join(webDir, 'src')), join(webDir, 'index.html')];
  const hits: Array<{ file: string; line: number; text: string }> = [];
  for (const f of all) {
    readFileSync(f, 'utf8')
      .split('\n')
      .forEach((text, i) => {
        if (WORDING.test(text) && BOUNDED.test(text)) {
          hits.push({ file: `web/${relative(webDir, f).replaceAll('\\', '/')}`, line: i + 1, text: text.trim() });
        }
      });
  }
  return hits;
}

function listedInNotes() {
  const notes = readFileSync(join(webDir, 'LANE_C_NOTES.md'), 'utf8');
  const section = notes.split('## Wording for Glory')[1] ?? '';
  const entries = [...section.matchAll(/^\d+\. `([^`:]+):(\d+)` · text: `(.*)`$/gm)];
  return entries.map((m) => ({ file: m[1], line: Number(m[2]), text: m[3] }));
}

it('the Wording for Glory list matches the grep of web/ exactly (count, place and text)', () => {
  const grep = grepWebWording();
  const listed = listedInNotes();
  expect(grep.length).toBeGreaterThan(0);
  expect(listed.length).toBe(grep.length);
  const byPlace = (a: { file: string; line: number }, b: { file: string; line: number }) =>
    a.file.localeCompare(b.file) || a.line - b.line;
  expect([...listed].sort(byPlace)).toEqual([...grep].sort(byPlace));
});

it('every listed place offers both replacements', () => {
  const notes = readFileSync(join(webDir, 'LANE_C_NOTES.md'), 'utf8');
  const section = notes.split('## Wording for Glory')[1] ?? '';
  const n = listedInNotes().length;
  expect([...section.matchAll(/^ {3}- Keep the claim: \S/gm)].length).toBe(n);
  expect([...section.matchAll(/^ {3}- Say Testnet only: \S/gm)].length).toBe(n);
});
