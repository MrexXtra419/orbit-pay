import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { formatAuthorizationHeader, parseWwwAuthenticate } from '@orbit-pay/mpp-core';
import { createOrbitPayApp } from '../src/index.js';

const merchantPk = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const payerPk = 'G' + 'B'.repeat(55);
const txHash = 'd'.repeat(64);

type MemoFn = (expectedMemo: string) => unknown;

async function setup(memoFn: MemoFn) {
  const calls = { count: 0 };
  const { app, store } = createOrbitPayApp({
    corsOrigin: 'https://web.example.test',
    mppSecretKey: 'test-fixture-hmac-secret',
    nodeEnv: 'test',
    recipientPublicKey: merchantPk,
    disableLiveHorizonIntel: true,
    verifier: async ({ expectedRecipient, expectedMinAmountXlm, expectedMemo }) => {
      calls.count += 1;
      return {
        valid: true,
        payer: payerPk,
        recipient: expectedRecipient,
        amountXlm: expectedMinAmountXlm.toFixed(7),
        ledger: 1,
        explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}`,
        memo: memoFn(expectedMemo) as string,
      };
    },
  });
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const post = (authorization?: string) =>
    fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
      body: JSON.stringify({ prompt: 'x' }),
    });

  const res = await post();
  const challenge = parseWwwAuthenticate(res.headers.get('www-authenticate') || '');
  assert.ok(challenge);
  const auth = formatAuthorizationHeader({
    challengeId: challenge.id,
    txHash,
    payer: payerPk,
    network: 'stellar:testnet',
    intent: 'charge',
  });
  return { server, store, calls, post, auth, id: challenge.id };
}

const nowSec = () => Math.floor(Date.now() / 1000);

test('expired challenge is rejected with 402 challenge_expired before the verifier runs', async () => {
  const t = await setup((m) => m);
  try {
    t.store.challenges.get(t.id)!.challenge.request.expiresAt = nowSec() - 1;
    const res = await t.post(t.auth);
    assert.equal(res.status, 402);
    assert.equal(((await res.json()) as { error: string }).error, 'challenge_expired');
    assert.equal(t.calls.count, 0);
  } finally {
    t.server.close();
  }
});

test('not-yet-expired challenges are accepted', async () => {
  for (const offset of [60, 300]) {
    const t = await setup((m) => m);
    try {
      t.store.challenges.get(t.id)!.challenge.request.expiresAt = nowSec() + offset;
      assert.equal((await t.post(t.auth)).status, 200);
    } finally {
      t.server.close();
    }
  }
});

test('verifier result with missing memo is rejected with 402 memo_mismatch', async () => {
  const t = await setup(() => undefined);
  try {
    const res = await t.post(t.auth);
    assert.equal(res.status, 402);
    assert.equal(((await res.json()) as { error: string }).error, 'memo_mismatch');
  } finally {
    t.server.close();
  }
});

test('verifier result with wrong-type memo is rejected with 402 memo_mismatch', async () => {
  const t = await setup(() => 123);
  try {
    const res = await t.post(t.auth);
    assert.equal(res.status, 402);
    assert.equal(((await res.json()) as { error: string }).error, 'memo_mismatch');
  } finally {
    t.server.close();
  }
});

test('mismatched memo is rejected, does not settle the challenge, and leaks no memo', async () => {
  const t = await setup(() => 'mpp_someoneelse0000000000');
  try {
    const res = await t.post(t.auth);
    assert.equal(res.status, 402);
    const text = await res.text();
    assert.equal((JSON.parse(text) as { error: string }).error, 'memo_mismatch');
    assert.ok(!text.includes('someoneelse'));
    assert.equal(t.store.challenges.get(t.id)!.settled, false);
    assert.equal(t.store.usedTxHashes.size, 0);
    assert.equal(t.store.receipts.length, 0);
  } finally {
    t.server.close();
  }
});

test('matching memo is accepted with a Payment-Receipt', async () => {
  const t = await setup((m) => m);
  try {
    const res = await t.post(t.auth);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('payment-receipt'));
    assert.equal(t.store.challenges.get(t.id)!.settled, true);
    assert.ok(t.store.usedTxHashes.has(txHash));
  } finally {
    t.server.close();
  }
});
