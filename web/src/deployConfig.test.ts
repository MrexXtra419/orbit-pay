import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

it('.env.example uses a placeholder API URL and no hardcoded host or secret', () => {
  const env = read('.env.example');
  expect(env).toMatch(/^VITE_API_BASE_URL=https:\/\/YOUR-API-GATEWAY\.example\.com$/m);
  expect(env).not.toMatch(/onrender\.com/);
  expect(env).not.toMatch(/^(?!#).*(secret|seed|password|token)/im);
});

it('vercel.json is valid, builds to dist and keeps the SPA rewrite', () => {
  const cfg = JSON.parse(read('vercel.json'));
  expect(cfg.outputDirectory).toBe('dist');
  expect(cfg.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' });
});

it('web/.nvmrc pins the same Node major as the CI workflow (Cloudflare Pages reads it)', () => {
  const nvmrc = read('.nvmrc').trim();
  const ci = readFileSync(resolve(root, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
  const ciNode = ci.match(/node-version:\s*(\d+)/)?.[1];
  expect(ciNode).toBeDefined();
  expect(nvmrc).toBe(ciNode);
});

it('the deploy notes list the Cloudflare Pages commands and warn about devDependencies', () => {
  const notes = read('LANE_C_NOTES.md');
  const section = notes.split('## Deploy: Cloudflare Pages on a fork')[1] ?? '';
  expect(section).toContain('npm ci');
  expect(section).toContain('npm run build');
  expect(section).toContain('dist');
  expect(section).toContain('NODE_VERSION');
  expect(section).toContain('VITE_API_BASE_URL');
  expect(section).toMatch(/NODE_ENV/);
});
