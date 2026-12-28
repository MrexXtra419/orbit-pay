import { describe, expect, it } from 'vitest';
import { plainError } from './errors';

const NET = 'Could not reach the API server. It may still be waking up: wait a moment and try again.';
const NOT_READY = 'The API server is not ready yet. Wait a moment and try again.';

describe('plainError', () => {
  it.each([
    ['fetch failed', NET],
    ['Failed to fetch', NET],
    ['NetworkError when attempting to fetch resource.', NET],
    ['Load failed', NET],
    ['connect ECONNREFUSED 127.0.0.1:8787', NET],
    ['getaddrinfo ENOTFOUND api.example.test', NET],
    ['Server returned an unreadable response (HTTP 502)', NOT_READY],
    ['Server returned an unreadable response (HTTP 200)', NOT_READY],
    ['Upstream error HTTP 503', NOT_READY],
    ['Gateway timeout (HTTP 504)', NOT_READY],
  ])('maps %j to plain words', (raw, expected) => {
    expect(plainError(raw)).toBe(expected);
  });

  it.each([
    'Could not reach the API server. Check your connection and try again.',
    'Per-call cap exceeded',
    'Friendbot down',
    'There is no agent wallet yet. Fund one on the Home tab, then try again.',
    'Call failed',
  ])('passes the already plain message %j through unchanged', (msg) => {
    expect(plainError(msg)).toBe(msg);
  });

  it('keeps the empty string empty', () => {
    expect(plainError('')).toBe('');
  });
});
