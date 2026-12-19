import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import {
  formatAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
} from '@orbit-pay/mpp-core';
import { createOrbitPayApp } from '../src/index.js';

test('HTTP 402 MPP Gateway issues challenge, verifies settlement, and blocks replay', async () => {
  const merchantPk = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
  const payerPk = 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
  const fakeTxHash = 'c'.repeat(64);

  const { app } = createOrbitPayApp({
    recipientPublicKey: merchantPk,
    verifier: async ({ txHash, expectedRecipient, expectedMinAmountXlm }) => ({
      valid: txHash === fakeTxHash,
      payer: payerPk,
      recipient: expectedRecipient,
      amountXlm: expectedMinAmountXlm.toFixed(7),
      ledger: 999001,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
    }),
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated request returns 402 + WWW-Authenticate: Payment
    const res402 = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });

    assert.equal(res402.status, 402);
    const wwwAuth = res402.headers.get('www-authenticate') || '';
    const challenge = parseWwwAuthenticate(wwwAuth);
    assert.ok(challenge, 'Challenge header should parse cleanly');
    assert.equal(challenge.method, 'stellar');
    assert.equal(challenge.request.amount, '0.2500000');
    assert.equal(challenge.request.recipient, merchantPk);

    // 2. Retry with valid Authorization: Payment succeeds with 200 + Payment-Receipt
    const authHeader = formatAuthorizationHeader({
      challengeId: challenge.id,
      txHash: fakeTxHash,
      payer: payerPk,
      network: 'stellar:testnet',
      intent: 'charge',
    });

    const res200 = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({ prompt: 'Test prompt' }),
    });

    assert.equal(res200.status, 200);
    const receipt = parsePaymentReceiptHeader(res200.headers.get('payment-receipt') || undefined);
    assert.ok(receipt, 'Payment-Receipt header should be present');
    assert.equal(receipt.status, 'settled');
    assert.equal(receipt.txHash, fakeTxHash);

    // 3. Replay of same challenge / txHash returns 409 Conflict
    const resReplay = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({ prompt: 'Replay attempt' }),
    });
    assert.equal(resReplay.status, 409);
  } finally {
    server.close();
  }
});
