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
