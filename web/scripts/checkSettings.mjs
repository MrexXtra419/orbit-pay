// Confirms web/.env.example, web/src (non-test) and web/LANE_C_NOTES.md name the same VITE_ settings.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NAME = /\bVITE_[A-Z0-9_]+\b/g;

function names(text) {
  return new Set(text.match(NAME) ?? []);
}

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

export function collectSettings(root = webDir) {
  const example = names(
    readFileSync(join(root, '.env.example'), 'utf8')
      .split('\n')
      .filter((line) => /^VITE_[A-Z0-9_]+=/.test(line))
      .join('\n')
  );
  const source = new Set();
  for (const file of walk(join(root, 'src'))) {
    if (!/\.(ts|tsx)$/.test(file) || /\.test\.(ts|tsx)$/.test(file) || file.endsWith('vite-env.d.ts')) continue;
    for (const n of names(readFileSync(file, 'utf8'))) source.add(n);
  }
  const notes = names(readFileSync(join(root, 'LANE_C_NOTES.md'), 'utf8'));
  return { example, source, notes };
}

export function compareSettings(root = webDir) {
  const { example, source, notes } = collectSettings(root);
  const problems = [];
  const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort();
  for (const [label, set] of [['LANE_C_NOTES.md', notes], ['web/src', source]]) {
    const missing = diff(example, set);
    const extra = diff(set, example);
    if (missing.length) problems.push(`${label} is missing: ${missing.join(', ')}`);
    if (extra.length) problems.push(`${label} has settings not in .env.example: ${extra.join(', ')}`);
  }
  return { ok: problems.length === 0, problems, example: [...example].sort() };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = compareSettings();
  if (result.ok) {
    console.log(`settings in sync: ${result.example.join(', ')}`);
  } else {
    console.error(result.problems.join('\n'));
    process.exit(1);
  }
}
