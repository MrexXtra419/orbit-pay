import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const notes = readFileSync(resolve(repoRoot, 'web/LANE_C_NOTES.md'), 'utf8');

const start = notes.indexOf('## 90-second demo click path');
const section = start === -1 ? '' : notes.slice(start);
const bullets = section.split('\n').filter((l) => l.startsWith('- **'));

function sources(line: string): string[] {
  const groups = [...line.matchAll(/\[src: ([^\]]*)\]/g)].map((m) => m[1]);
  return groups.flatMap((g) => [...g.matchAll(/`([^`]+)`/g)].map((x) => x[1]));
}

describe('90-second demo click path in the notes', () => {
  it('has the click path lines (an empty parse cannot pass)', () => {
    expect(bullets.length).toBeGreaterThanOrEqual(9);
  });

  it('every line names a source file or command', () => {
    for (const line of bullets) {
      expect(sources(line).length, line.slice(0, 60)).toBeGreaterThan(0);
    }
  });

  it('every cited file exists and every cited line number is inside the file', () => {
    for (const line of bullets) {
      for (const src of sources(line)) {
        const m = src.match(/^([\w./-]+\.\w+)(?::(\d+))?$/);
        if (!m) continue; // a description such as `web/LANE_C_NOTES.md` "API wake-up check" is handled below
        const file = resolve(repoRoot, m[1]);
        expect(existsSync(file), `${m[1]} (${line.slice(0, 40)})`).toBe(true);
        if (m[2]) {
          const lines = readFileSync(file, 'utf8').split('\n').length;
          expect(Number(m[2]), `${src} past end of file`).toBeLessThanOrEqual(lines);
        }
      }
    }
  });

  it('each contract ID or hash in a line exists at the cited line of the cited file', () => {
    const idRe = /\b(C[A-Z2-7]{55}|G[A-Z2-7]{55}|[0-9a-f]{64})\b/g;
    for (const part of bullets.join('\n').split(/(?<=\])\s*;\s*/)) {
      const ids = [...part.matchAll(idRe)].map((m) => m[1]);
      const cited = sources(part)
        .map((s) => s.match(/^([\w./-]+):(\d+)$/))
        .filter((m): m is RegExpMatchArray => !!m);
      for (const id of ids) {
        const ok = cited.some(([, f, n]) => {
          const text = readFileSync(resolve(repoRoot, f), 'utf8').split('\n')[Number(n) - 1] ?? '';
          return text.includes(id);
        });
        expect(ok, `${id} not found at its cited line`).toBe(true);
      }
    }
  });
});
