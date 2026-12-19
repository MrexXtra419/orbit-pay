import { describe, expect, it } from 'vitest';
import {
  decodeBase64Url,
  decodeCredentialHeader,
  decodeReceiptHeader,
  parseWwwAuthenticate,
} from './wire';

// Shapes and encodings mirror packages/mpp-core/src/index.ts (formatWwwAuthenticate,
// formatAuthorizationHeader, formatPaymentReceiptHeader: canonical JSON -> base64url, no padding),
// packages/mpp-core/tests/mpp.test.ts and server/tests/gateway.test.ts. Challenge ids follow
// server/src/security.ts: mpp_<12hex nonce><8hex hmac>.
function b64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const RECIPIENT = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const ID = 'mpp_a1b2c3d4e5f60789abcd';
const request = {
  amount: '0.2500000',
  amountStroops: '2500000',
  asset: 'XLM',
  recipient: RECIPIENT,
  network: 'stellar:testnet',
  description: 'Metered AI Inference Call ~?>',
  endpoint: '/api/ai/analyze',
  expiresAt: 1798000000,
  memo: ID,
};
const wwwAuth = `Payment id="${ID}", realm="orbit-pay", method="stellar", intent="charge", request="${b64url(JSON.stringify(request))}"`;
const credential = {
  challengeId: ID,
  txHash: 'c4c0dc1a83f49510d29e847aa9c9a124b8d9343054668fe0b09596d0aabe491f',
  payer: RECIPIENT,
  network: 'stellar:testnet',
  intent: 'charge',
};
const authHeader = `Payment credential="${b64url(JSON.stringify(credential))}"`;
const receipt = {
  status: 'settled',
  challengeId: ID,
  txHash: credential.txHash,
  payer: RECIPIENT,
  recipient: RECIPIENT,
  amount: '0.2500000',
  asset: 'XLM',
  network: 'stellar:testnet',
  ledger: 6333251,
  settledAt: '2026-12-19T10:00:00.000Z',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};
const receiptHeader = `receipt="${b64url(JSON.stringify(receipt))}"`;

describe('decodeBase64Url', () => {
  it('decodes url-safe alphabet without padding, including utf-8', () => {
    const text = '{"q":"???>>>~~~ é €"}';
    const enc = b64url(text);
    expect(/[-_]/.test(enc)).toBe(true);
    expect(enc.includes('=')).toBe(false);
    expect(decodeBase64Url(enc)).toBe(text);
  });
  it('returns null for malformed input instead of throwing', () => {
    expect(decodeBase64Url('***not base64***')).toBeNull();
    expect(decodeBase64Url('a')).toBeNull();
    expect(decodeBase64Url(undefined as unknown as string)).toBeNull();
  });
});

describe('parseWwwAuthenticate', () => {
  it('parses params and decodes the request payload', () => {
    const parsed = parseWwwAuthenticate(wwwAuth);
    expect(parsed?.params).toMatchObject({ id: ID, realm: 'orbit-pay', method: 'stellar', intent: 'charge' });
    expect(parsed?.request).toEqual(request);
  });
  it('tolerates a WWW-Authenticate: prefix', () => {
    expect(parseWwwAuthenticate(`WWW-Authenticate: ${wwwAuth}`)?.request).toEqual(request);
  });
  it('keeps params but request null when the payload is garbage', () => {
    const parsed = parseWwwAuthenticate('Payment id="x", request="@@@"');
    expect(parsed?.params.id).toBe('x');
    expect(parsed?.request).toBeNull();
  });
  it('returns null for non-Payment or empty headers', () => {
    expect(parseWwwAuthenticate('Bearer realm="x"')).toBeNull();
    expect(parseWwwAuthenticate('')).toBeNull();
    expect(parseWwwAuthenticate(undefined as unknown as string)).toBeNull();
  });
});

describe('decodeCredentialHeader / decodeReceiptHeader', () => {
  it('decodes a credential', () => {
    expect(decodeCredentialHeader(authHeader)).toEqual(credential);
    expect(decodeCredentialHeader(`Authorization: ${authHeader}`)).toEqual(credential);
  });
  it('decodes a receipt', () => {
    expect(decodeReceiptHeader(receiptHeader)).toEqual(receipt);
    expect(decodeReceiptHeader(`Payment-Receipt: ${receiptHeader}`)).toEqual(receipt);
  });
  it('returns null on malformed input', () => {
    expect(decodeCredentialHeader('Payment credential="%%%"')).toBeNull();
    expect(decodeCredentialHeader('Payment nothing')).toBeNull();
    expect(decodeCredentialHeader('')).toBeNull();
    expect(decodeReceiptHeader('receipt="!!"')).toBeNull();
    expect(decodeReceiptHeader(`receipt="${b64url('not json')}"`)).toBeNull();
    expect(decodeReceiptHeader('')).toBeNull();
  });
});
