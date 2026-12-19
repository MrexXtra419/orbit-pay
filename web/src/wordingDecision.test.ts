import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const webDir = resolve(__dirname, '..');
const read = (f: string) => readFileSync(join(webDir, f), 'utf8');
const notes = read('LANE_C_NOTES.md');
const section = notes.split('## Wording for Glory')[1] ?? '';

// Lines whose wording was changed by Glory's decision. Each old text must never come back.
const CHANGED: Array<{ file: string; oldText: string; newText: string }> = [
  {
    file: 'src/components/EndpointsCard.tsx',
    oldText: '(Live Mainnet &amp; Testnet Data)',
    newText: '(Testnet Payments; Mainnet &amp; Testnet Data)',
  },
];

it.each(CHANGED)('$file keeps the decided wording and never returns to the old text', ({ file, oldText, newText }) => {
  const src = read(file);
  expect(src).not.toContain(oldText);
  expect(src).toContain(newText);
});

it('every listed place records a decision (keep or Testnet-only) with a reason', () => {
  const entries = [...section.matchAll(/^\d+\. `[^`]+` · text:/gm)].length;
  const decisions = [...section.matchAll(/^ {3}- Decision: (keep|Testnet-only) — \S.{10,}$/gm)];
  expect(entries).toBe(16);
  expect(decisions.length).toBe(entries);
  expect(decisions.filter((d) => d[1] === 'Testnet-only').length).toBe(CHANGED.length);
});

it('documents the grep command and its count, and the count is current', () => {
  const m = section.match(/Raw grep count: (\d+) lines\./);
  expect(m).not.toBeNull();
  const cmd = "grep -rniE 'mainnet|audit' web/src web/index.html --include=*.ts --include=*.tsx --include=index.html | grep -v '\\.test\\.' | wc -l";
  expect(section).toContain(cmd);
  const files = [
    ...(function* walk(dir: string): Generator<string> {
      for (const e of readdirSync(dir)) {
        const full = join(dir, e);
        if (statSync(full).isDirectory()) yield* walk(full);
        else if (/\.(ts|tsx)$/.test(full) && !/\.test\./.test(full)) yield full;
      }
    })(join(webDir, 'src')),
    join(webDir, 'index.html'),
  ];
  const count = files
    .flatMap((f) => readFileSync(f, 'utf8').split('\n'))
    .filter((l) => /mainnet|audit/i.test(l)).length;
  expect(Number(m![1])).toBe(count);
});

it('lists open questions for Isaiah and Glory', () => {
  expect(section).toMatch(/### Questions for Isaiah and Glory/);
});
