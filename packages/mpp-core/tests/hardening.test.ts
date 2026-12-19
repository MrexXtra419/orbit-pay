import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalJson,
  challengeMemoMatches,
  evaluateSpendingPolicy,
  formatAuthorizationHeader,
  formatPaymentReceiptHeader,
  formatWwwAuthenticate,
  fromBase64Url,
  isChallengeExpired,
  parseAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
  stroopsToXlm,
  toBase64Url,
  xlmToStroops,
  type AgentSpendingPolicy,
  type MppChallenge,
} from '../src/index.js';

const KEY_A = 'G' + 'A'.repeat(54) + 'B';
const KEY_B = 'G' + 'B'.repeat(55);
const HASH = 'a'.repeat(64);

const challenge = (over: Partial<MppChallenge> = {}): MppChallenge => ({
  id: 'mpp_abcdef012345deadbeef',
  realm: 'orbitpay.local',
  method: 'stellar',
  intent: 'charge',
  request: {
    amount: '0.2500000',
    amountStroops: '2500000',
    asset: 'XLM',
    recipient: KEY_A,
    network: 'stellar:testnet',
    description: 'd',
    endpoint: '/api/x',
    expiresAt: 1900000000,
  },
  ...over,
});

const policy = (over: Partial<AgentSpendingPolicy> = {}): AgentSpendingPolicy => ({
  agentPublicKey: KEY_B,
  label: 'a',
  maxPerCallXlm: 0.5,
  maxSessionBudgetXlm: 1,
  spentXlm: 0,
  active: true,
  callsCount: 0,
  updatedAt: '2026-12-19T00:00:00.000Z',
  ...over,
});

test('xlmToStroops: exact for valid decimals', () => {
  assert.equal(xlmToStroops('0.0000001'), 1n);
  assert.equal(xlmToStroops('123'), 1_230_000_000n);
  assert.equal(xlmToStroops(0.25), 2_500_000n);
  assert.equal(xlmToStroops(0.1000001), 1_000_001n);
  assert.equal(xlmToStroops('0'), 0n);
});

test('xlmToStroops: rejects sci-notation, junk suffix, sign, sub-stroop, NaN, drift', () => {
  for (const bad of ['1e3', '0.25abc', '-1', '+1', ' 1', '1 ', '', '.5', '1.', '0.00000001', 'NaN', 'Infinity', '0x10']) {
    assert.throws(() => xlmToStroops(bad), undefined, `string ${JSON.stringify(bad)}`);
  }
  for (const bad of [NaN, Infinity, -Infinity, -0.5, 1e21, 1e-8, 0.1 + 0.2]) {
    assert.throws(() => xlmToStroops(bad), undefined, `number ${bad}`);
  }
  assert.throws(() => xlmToStroops('922337203686'), /out of range/);
});

test('stroopsToXlm: rejects junk and negatives', () => {
  assert.equal(stroopsToXlm('1'), '0.0000001');
  for (const bad of ['', 'abc', '-1', '1.5', -1n, -1, 1.5, NaN]) {
    assert.throws(() => stroopsToXlm(bad as never));
  }
});

test('canonicalJson: RFC 8785 behaviour', () => {
  assert.equal(canonicalJson({ b: 1, a: [undefined, 2], c: undefined }), '{"a":[null,2],"b":1}');
  assert.equal(canonicalJson(null), 'null');
  assert.throws(() => canonicalJson({ a: NaN }), TypeError);
  assert.throws(() => canonicalJson([Infinity]), TypeError);
  assert.throws(() => canonicalJson(undefined), TypeError);
  assert.throws(() => canonicalJson({ a: 1n }), TypeError);
  assert.equal(canonicalJson({ '\u00e9': 1, z: 2, '\ud83d\ude00': 3 }), '{"z":2,"\u00e9":1,"\ud83d\ude00":3}');
});

test('fromBase64Url: strict charset', () => {
  assert.deepEqual(fromBase64Url(toBase64Url('{"a":1}')), { a: 1 });
  assert.throws(() => fromBase64Url('e30='));
  assert.throws(() => fromBase64Url('e 30'));
});

test('parseWwwAuthenticate: valid round trip and fail-closed rejections', () => {
  const good = formatWwwAuthenticate(challenge());
  assert.deepEqual(parseWwwAuthenticate(good), challenge());
  assert.equal(parseWwwAuthenticate(formatWwwAuthenticate(challenge({ intent: 'session' })))?.intent, 'session');

  const reqB64 = good.match(/request="([^"]+)"/)![1];
  const hdr = (o: Record<string, string>) =>
    'Payment ' + Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(', ');
  const base = { id: 'mpp_ok', realm: 'r', method: 'stellar', intent: 'charge', request: reqB64 };

  assert.notEqual(parseWwwAuthenticate(hdr(base)), null);
  assert.equal(parseWwwAuthenticate(hdr({ ...base, intent: 'subscribe' })), null, 'unknown intent');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, intent: '' })), null, 'empty intent');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, id: '' })), null, 'empty id');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, id: 'a'.repeat(29) })), null, 'id over 28 bytes');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, id: 'bad id!' })), null, 'id charset');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, method: 'card' })), null);
  assert.equal(parseWwwAuthenticate(hdr({ ...base, request: '!!!' })), null, 'bad base64 must not throw');
  assert.equal(parseWwwAuthenticate(hdr({ ...base, request: toBase64Url('not json') })), null);
  assert.equal(parseWwwAuthenticate(hdr({ ...base, request: toBase64Url('[1]') })), null);
  assert.equal(parseWwwAuthenticate(good + ', id="mpp_dup"'), null, 'duplicate param');
  assert.equal(parseWwwAuthenticate(good + ' garbage'), null, 'trailing junk');
  assert.equal(parseWwwAuthenticate(''), null);
  assert.equal(parseWwwAuthenticate('Bearer abc'), null);
});

test('parseWwwAuthenticate: rejects bad request amounts / fields', () => {
  const bad = (patch: Record<string, unknown>) => {
    const c = challenge();
    const req = { ...c.request, ...patch };
    return parseWwwAuthenticate(
      `Payment id="${c.id}", realm="r", method="stellar", intent="charge", request="${toBase64Url(canonicalJson(req))}"`
    );
  };
  assert.notEqual(bad({}), null);
  assert.equal(bad({ amount: '-0.1' }), null);
  assert.equal(bad({ amount: '0' , amountStroops: '0' }), null, 'zero');
  assert.equal(bad({ amount: '1e3' }), null);
  assert.equal(bad({ amount: 'abc' }), null);
  assert.equal(bad({ amountStroops: '2500001' }), null, 'amount/stroops mismatch');
  assert.equal(bad({ amountStroops: '-5' }), null);
  assert.equal(bad({ amount: undefined }), null, 'missing amount');
  assert.equal(bad({ network: 'stellar:mars' }), null);
  assert.equal(bad({ recipient: 'nope' }), null);
  assert.equal(bad({ expiresAt: 'soon' }), null);
  assert.equal(bad({ expiresAt: 0 }), null);
});

test('isChallengeExpired and memo binding', () => {
  assert.equal(isChallengeExpired(challenge(), 1899999999), false);
  assert.equal(isChallengeExpired(challenge(), 1900000000), true);
  assert.equal(isChallengeExpired(challenge(), NaN), true);
  const id = 'mpp_abcdef012345deadbeef';
  assert.equal(challengeMemoMatches(id, id), true);
  assert.equal(challengeMemoMatches(id, id + 'x'), false);
  assert.equal(challengeMemoMatches(id, ''), false);
  assert.equal(challengeMemoMatches('', ''), false);
  assert.equal(challengeMemoMatches(id, undefined), false);
  assert.equal(challengeMemoMatches('a'.repeat(29), 'a'.repeat(29)), false);
});

test('parseAuthorizationHeader / parsePaymentReceiptHeader: strict', () => {
  const cred = { challengeId: 'mpp_ok', txHash: HASH, payer: KEY_B, network: 'stellar:testnet' as const, intent: 'charge' as const };
  assert.deepEqual(parseAuthorizationHeader(formatAuthorizationHeader(cred)), cred);
  const mk = (c: object) => `Payment credential="${toBase64Url(canonicalJson(c))}"`;
  assert.equal(parseAuthorizationHeader(mk({ ...cred, txHash: 'zz' })), null);
  assert.equal(parseAuthorizationHeader(mk({ ...cred, intent: 'x' })), null);
  assert.equal(parseAuthorizationHeader(mk({ ...cred, network: 'x' })), null);
  assert.equal(parseAuthorizationHeader(mk({ ...cred, challengeId: '' })), null);
  assert.equal(parseAuthorizationHeader(mk({ ...cred, payer: 5 })), null);
  assert.equal(parseAuthorizationHeader('Payment credential="!!!"'), null);
  assert.equal(parseAuthorizationHeader(undefined), null);

  const receipt = {
    status: 'settled' as const, challengeId: 'mpp_ok', txHash: HASH, payer: KEY_B, recipient: KEY_A,
    amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet' as const, ledger: 5,
    settledAt: '2026-12-19T00:00:00.000Z', explorerUrl: 'https://x/y',
  };
  assert.deepEqual(parsePaymentReceiptHeader(formatPaymentReceiptHeader(receipt)), receipt);
  const mr = (r: object) => `receipt="${toBase64Url(canonicalJson(r))}"`;
  assert.equal(parsePaymentReceiptHeader(mr({ ...receipt, status: 'pending' })), null);
  assert.equal(parsePaymentReceiptHeader(mr({ ...receipt, amount: '-1' })), null);
  assert.equal(parsePaymentReceiptHeader(mr({ ...receipt, ledger: 1.5 })), null);
  assert.equal(parsePaymentReceiptHeader('receipt="!!!"'), null);
  assert.equal(parsePaymentReceiptHeader('receipt="a", receipt="b"'), null);
});

test('evaluateSpendingPolicy: exact boundaries (no float drift)', () => {
  assert.equal(evaluateSpendingPolicy(policy(), 0.5).allowed, true, 'at per-call cap');
  assert.equal(evaluateSpendingPolicy(policy(), 0.5000001).code, 'EXCEEDS_PER_CALL_CAP', 'cap + 1 stroop');
  assert.equal(evaluateSpendingPolicy(policy({ spentXlm: 0.7 }), 0.3).allowed, true, 'exactly exhausts budget');
  assert.equal(evaluateSpendingPolicy(policy({ spentXlm: 0.7 }), 0.3000001).code, 'EXCEEDS_SESSION_BUDGET');
  assert.equal(evaluateSpendingPolicy(policy({ maxPerCallXlm: 1, maxSessionBudgetXlm: 0.3, spentXlm: 0.1 }), 0.2).allowed, true, '0.1+0.2 vs 0.3');
  assert.equal(evaluateSpendingPolicy(policy({ spentXlm: 0.7 }), 0.3).remainingBudgetXlm, 0);
  assert.equal(evaluateSpendingPolicy(policy({ spentXlm: 0.1 }), 0.2).remainingBudgetXlm, 0.7);
});

test('evaluateSpendingPolicy: fails closed on malformed policy or amount', () => {
  for (const bad of [NaN, Infinity, -1, undefined as unknown as number]) {
    assert.equal(evaluateSpendingPolicy(policy({ maxPerCallXlm: bad }), 0.1).code, 'INVALID_POLICY');
    assert.equal(evaluateSpendingPolicy(policy({ maxSessionBudgetXlm: bad }), 0.1).code, 'INVALID_POLICY');
    assert.equal(evaluateSpendingPolicy(policy({ spentXlm: bad }), 0.1).code, 'INVALID_POLICY');
  }
  for (const bad of [0, -0.1, NaN, Infinity, 0.12345678, undefined as unknown as number]) {
    const r = evaluateSpendingPolicy(policy(), bad);
    assert.equal(r.allowed, false);
    assert.equal(r.code, 'INVALID_AMOUNT');
  }
  assert.equal(evaluateSpendingPolicy(policy({ active: undefined as unknown as boolean }), 0.1).code, 'AGENT_REVOKED');
  assert.equal(evaluateSpendingPolicy(policy({ spentXlm: 5 }), 0.1).remainingBudgetXlm, 0);
});
