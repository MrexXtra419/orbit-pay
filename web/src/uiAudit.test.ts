import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const notes = readFileSync(resolve(webDir, 'LANE_C_NOTES.md'), 'utf8');
const start = notes.indexOf('## UI audit (day 5)');
const end = notes.indexOf('\n## ', start + 5);
const section = start === -1 ? '' : notes.slice(start, end === -1 ? undefined : end);

function findFile(name: string): string | null {
  const walk = (dir: string): string | null => {
    for (const e of readdirSync(dir)) {
      if (e === 'node_modules' || e === 'dist') continue;
      const full = join(dir, e);
      if (statSync(full).isDirectory()) {
        const hit = walk(full);
        if (hit) return hit;
      } else if (full.endsWith('/' + name) || full === name) return full;
    }
    return null;
  };
  return walk(resolve(webDir, 'src'));
}

describe('UI audit (day 5) in the notes', () => {
  const problems = section.split('\n').filter((l) => /^\d+\. \*\*/.test(l));

  it('lists exactly 10 problems, each with at least one file:line', () => {
    expect(problems).toHaveLength(10);
    for (const p of problems) expect(p, p.slice(0, 50)).toMatch(/\w+\.(tsx|ts|css):\d+/);
  });

  it('every cited file exists and every cited line is inside that file', () => {
    const refs = [...section.matchAll(/([\w/.-]+\.(?:tsx|ts|css)):(\d+)(?:-(\d+))?/g)];
    expect(refs.length).toBeGreaterThan(15);
    for (const [, file, from, to] of refs) {
      const base = file.split('/').pop()!;
      const full = findFile(base);
      expect(full, `${file} not found`).not.toBeNull();
      const n = readFileSync(full!, 'utf8').split('\n').length;
      expect(Number(to ?? from), `${file}:${from}${to ? '-' + to : ''} is past the end (${n} lines)`).toBeLessThanOrEqual(n);
    }
  });
});
