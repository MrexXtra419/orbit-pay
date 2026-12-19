import { expect, it } from 'vitest';
import { readJson } from './api';

it('parses valid JSON and carries status', async () => {
  const r = await readJson<{ a: number }>(new Response('{"a":1}', { status: 200 }));
  expect(r).toEqual({ ok: true, data: { a: 1 }, status: 200 });
});

it('keeps parsed JSON on error statuses', async () => {
  const r = await readJson(new Response('{"error":"nope"}', { status: 400 }));
  expect(r).toEqual({ ok: true, data: { error: 'nope' }, status: 400 });
});

it('fails with a readable message on an empty body', async () => {
  const r = await readJson(new Response('', { status: 502 }));
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.status).toBe(502);
    expect(r.error).toBe('Server returned an unreadable response (HTTP 502)');
  }
});

it('fails with a readable message on an HTML body', async () => {
  const r = await readJson(new Response('<html>Bad Gateway</html>', { status: 502 }));
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toContain('HTTP 502');
});
