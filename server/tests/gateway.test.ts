import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import {
  formatAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
} from '@orbit-pay/mpp-core';
import { createSignedChallengeId, verifySignedChallengeId } from '../src/security.js';
import { createOrbitPayApp } from '../src/index.js';

test('HMAC-signed challenge IDs verify cleanly and reject tampering', () => {
  const secret = 'unit-test-secret';
  const id = createSignedChallengeId(secret);
  assert.equal(id.length, 24);
  assert.equal(verifySignedChallengeId(id, secret), true);
  assert.equal(verifySignedChallengeId(id, 'wrong-secret'), false);
  assert.equal(verifySignedChallengeId('mpp_forged00000000000000', secret), false);
});

test('HTTP 402 MPP Gateway enforces HMAC auth, security headers, settlement, and replay defense', async () => {
  const merchantPk = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
  const payerPk = 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
  const fakeTxHash = 'c'.repeat(64);

  const { app } = createOrbitPayApp({
    corsOrigin: 'https://web.example.test',
    mppSecretKey: 'test-fixture-hmac-secret',
    nodeEnv: 'test',
    recipientPublicKey: merchantPk,
    disableLiveHorizonIntel: true,
    verifier: async ({ txHash, expectedRecipient, expectedMinAmountXlm, expectedMemo }) => ({
      valid: txHash === fakeTxHash,
      payer: payerPk,
      recipient: expectedRecipient,
      amountXlm: expectedMinAmountXlm.toFixed(7),
      ledger: 999001,
      memo: expectedMemo,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
    }),
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated request returns 402 + security headers + WWW-Authenticate: Payment
    const res402 = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });

    assert.equal(res402.status, 402);
    assert.equal(res402.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res402.headers.get('x-frame-options'), 'DENY');
    assert.equal(res402.headers.get('x-powered-by'), null);

    const wwwAuth = res402.headers.get('www-authenticate') || '';
    const challenge = parseWwwAuthenticate(wwwAuth);
    assert.ok(challenge, 'Challenge header should parse cleanly');
    assert.equal(challenge.method, 'stellar');
    assert.equal(challenge.request.amount, '0.2500000');

    // 2. Forged challenge ID is rejected with 402 invalid_challenge_signature
    const forgedAuth = formatAuthorizationHeader({
      challengeId: 'mpp_forged1234567890abcd',
      txHash: fakeTxHash,
      payer: payerPk,
      network: 'stellar:testnet',
      intent: 'charge',
    });
    const resForged = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: forgedAuth },
      body: JSON.stringify({ prompt: 'Forged' }),
    });
    assert.equal(resForged.status, 402);
    const forgedJson = (await resForged.json()) as { error: string };
    assert.equal(forgedJson.error, 'invalid_challenge_signature');

    // 3. Valid Authorization: Payment succeeds with 200 + Payment-Receipt
    const authHeader = formatAuthorizationHeader({
      challengeId: challenge.id,
      txHash: fakeTxHash,
      payer: payerPk,
      network: 'stellar:testnet',
      intent: 'charge',
    });

    const res200 = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });

    assert.equal(res200.status, 200);
    const receipt = parsePaymentReceiptHeader(res200.headers.get('payment-receipt') || undefined);
    assert.ok(receipt, 'Payment-Receipt header should be present');
    assert.equal(receipt.status, 'settled');
    assert.equal(receipt.txHash, fakeTxHash);

    // 4. Replay of same challenge / txHash returns 409 Conflict
    const resReplay = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader },
      body: JSON.stringify({ prompt: 'Replay attempt' }),
    });
    assert.equal(resReplay.status, 409);
  } finally {
    server.close();
  }
});
