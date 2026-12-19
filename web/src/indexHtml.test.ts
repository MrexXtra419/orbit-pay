import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');

it('has meta description, theme-color, og tags and a favicon', () => {
  expect(html).toMatch(/<meta\s+name="description"\s+content="[^"]{20,}"/);
  expect(html).toMatch(/<meta\s+name="theme-color"\s+content="#[0-9a-fA-F]{3,8}"/);
  expect(html).toMatch(/<meta\s+property="og:title"\s+content="[^"]+"/);
  expect(html).toMatch(/<meta\s+property="og:description"\s+content="[^"]+"/);
  expect(html).toMatch(/<link\s+rel="icon"\s+[^>]*href="[^"]+"/);
});

it('references no external hosts for the favicon', () => {
  const icon = html.match(/<link\s+rel="icon"[^>]*>/)?.[0] ?? '';
  expect(icon).not.toMatch(/https?:\/\//);
});
