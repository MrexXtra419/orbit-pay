import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const srcDir = resolve(__dirname);
// Stellar contract IDs: 56 chars, start with C, base32 alphabet.
const CONTRACT_ID = /\bC[A-Z2-7]{55}\b/g;
const URL_RE = /https?:\/\/[^\s'"`)<>]+/g;
// Hosts that are allowed to appear in source: block explorer links and XML namespaces.
const ALLOWED_HOSTS = new Set(['stellar.expert', 'www.w3.org']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(full) && !/\.test\.(ts|tsx)$/.test(full) ? [full] : [];
  });
}

export function findHardcoded(files: Array<{ name: string; text: string }>): string[] {
  const hits: string[] = [];
  for (const { name, text } of files) {
    for (const m of text.match(CONTRACT_ID) ?? []) hits.push(`${name}: contract ID ${m}`);
    for (const u of text.match(URL_RE) ?? []) {
      let host = '';
      try {
        host = new URL(u.replace(/\$\{.*$/, '')).hostname;
      } catch {
        host = u;
      }
      if (!ALLOWED_HOSTS.has(host)) hits.push(`${name}: address ${u}`);
    }
  }
  return hits;
}

it('web/src has no hardcoded contract ID, API address or RPC address (non-test files)', () => {
  const files = sourceFiles(srcDir).map((f) => ({
    name: relative(srcDir, f),
    text: readFileSync(f, 'utf8'),
  }));
  expect(files.length).toBeGreaterThan(5);
  expect(findHardcoded(files)).toEqual([]);
});

it('the detector flags a contract ID, an API URL and an RPC URL', () => {
  const fake = `C${'B'.repeat(55)}`;
  const hits = findHardcoded([
    { name: 'a.ts', text: `const id = '${fake}';` },
    { name: 'b.ts', text: `fetch('https://api.fake.example/x')` },
    { name: 'c.ts', text: `const rpc = 'https://soroban-testnet.stellar.org';` },
    { name: 'd.ts', text: 'href={`https://stellar.expert/explorer/testnet/contract/${id}`}' },
  ]);
  expect(hits).toHaveLength(3);
  expect(hits.join('\n')).toContain(fake);
});
