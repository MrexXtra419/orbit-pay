import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSpendingPolicy,
  formatAuthorizationHeader,
  formatPaymentReceiptHeader,
  formatWwwAuthenticate,
  parseAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
  stroopsToXlm,
  xlmToStroops,
  type AgentSpendingPolicy,
  type MppChallenge,
} from '../src/index.js';

test('MPP WWW-Authenticate header round-trip encoding/decoding', () => {
  const challenge: MppChallenge = {
    id: 'mpp_ch_test123',
    realm: 'orbitpay.local',
    method: 'stellar',
    intent: 'charge',
    request: {
      amount: '0.2500000',
      amountStroops: '2500000',
      asset: 'XLM',
      recipient: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
      network: 'stellar:testnet',
      description: 'AI Market Sentiment Analysis',
      endpoint: '/api/ai/analyze',
      expiresAt: 1900000000,
    },
  };

  const header = formatWwwAuthenticate(challenge);
  assert.match(header, /^Payment id="mpp_ch_test123"/);
  assert.match(header, /method="stellar"/);
  assert.match(header, /intent="charge"/);

  const parsed = parseWwwAuthenticate(header);
  assert.deepEqual(parsed, challenge);
});

test('MPP Authorization and Payment-Receipt header round-trips', () => {
  const cred = {
    challengeId: 'mpp_ch_abc',
    txHash: 'a'.repeat(64),
    payer: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
    network: 'stellar:testnet' as const,
    intent: 'charge' as const,
  };

  const authHeader = formatAuthorizationHeader(cred);
  assert.deepEqual(parseAuthorizationHeader(authHeader), cred);

  const receipt = {
    status: 'settled' as const,
    challengeId: 'mpp_ch_abc',
    txHash: 'a'.repeat(64),
    payer: cred.payer,
    recipient: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
    amount: '0.2500000',
    asset: 'XLM',
    network: 'stellar:testnet' as const,
    ledger: 123456,
    settledAt: '2026-12-19T14:00:00.000Z',
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${'a'.repeat(64)}`,
  };
  const receiptHeader = formatPaymentReceiptHeader(receipt);
  assert.deepEqual(parsePaymentReceiptHeader(receiptHeader), receipt);
});

test('Spending policy enforces per-call cap, session budget, and kill-switch', () => {
  const basePolicy: AgentSpendingPolicy = {
    agentPublicKey: 'GAGENT',
    label: 'Research Agent',
    maxPerCallXlm: 0.5,
    maxSessionBudgetXlm: 1.0,
    spentXlm: 0.4,
    active: true,
    callsCount: 1,
    updatedAt: new Date().toISOString(),
  };

  assert.equal(evaluateSpendingPolicy(basePolicy, 0.5).allowed, true);
  assert.equal(evaluateSpendingPolicy(basePolicy, 0.6).code, 'EXCEEDS_PER_CALL_CAP');
  assert.equal(evaluateSpendingPolicy({ ...basePolicy, spentXlm: 0.8 }, 0.3).code, 'EXCEEDS_SESSION_BUDGET');
  assert.equal(evaluateSpendingPolicy({ ...basePolicy, active: false }, 0.1).code, 'AGENT_REVOKED');
});

test('Exact stroops conversion', () => {
  assert.equal(xlmToStroops('0.25'), 2_500_000n);
  assert.equal(stroopsToXlm(2_500_000n), '0.2500000');
});
