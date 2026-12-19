/**
 * @orbit-pay/mpp-core
 * Implements the 2026 Stellar Machine Payments Protocol (MPP / HTTP 402)
 * wire format (`WWW-Authenticate: Payment`, `Authorization: Payment`, `Payment-Receipt`)
 * and deterministic spending-cap policy evaluation.
 */

export type MppIntent = 'charge' | 'session';

export interface MppPaymentRequest {
  amount: string; // Decimal string in asset units, e.g. "0.2500000"
  amountStroops: string; // Integer base units (1 XLM = 10_000_000 stroops)
  asset: 'XLM' | string;
  recipient: string; // Stellar G... public key
  network: 'stellar:testnet' | 'stellar:pubnet';
  description: string;
  endpoint: string;
  expiresAt: number; // Unix timestamp in seconds
  vaultContractId?: string;
}

export interface MppChallenge {
  id: string;
  realm: string;
  method: 'stellar';
  intent: MppIntent;
  request: MppPaymentRequest;
}

export interface MppCredential {
  challengeId: string;
  txHash: string;
  payer: string; // Stellar G... public key
  network: 'stellar:testnet' | 'stellar:pubnet';
  intent: MppIntent;
  sessionId?: string;
}

export interface MppReceipt {
  status: 'settled';
  challengeId: string;
  txHash: string;
  payer: string;
  recipient: string;
  amount: string;
  asset: string;
  network: 'stellar:testnet' | 'stellar:pubnet';
  ledger?: number;
  settledAt: string;
  explorerUrl: string;
}

export interface AgentSpendingPolicy {
  agentPublicKey: string;
  label: string;
  maxPerCallXlm: number;
  maxSessionBudgetXlm: number;
  spentXlm: number;
  active: boolean;
  callsCount: number;
  updatedAt: string;
}

export interface PolicyEvaluationResult {
  allowed: boolean;
  reason?: string;
  code?:
    | 'AGENT_REVOKED'
    | 'INVALID_POLICY'
    | 'INVALID_AMOUNT'
    | 'EXCEEDS_PER_CALL_CAP'
    | 'EXCEEDS_SESSION_BUDGET';
  remainingBudgetXlm: number;
}

export const STROOPS_PER_XLM = 10_000_000;

/** Largest amount representable by a Stellar i64 stroop balance. */
export const MAX_STROOPS = 9_223_372_036_854_775_807n;

/** Stellar `Memo.text` is limited to 28 bytes. */
export const MAX_MEMO_TEXT_BYTES = 28;

const DECIMAL_XLM_RE = /^\d+(?:\.\d{1,7})?$/;
const CHALLENGE_ID_RE = /^[A-Za-z0-9_-]+$/;
const TX_HASH_RE = /^[0-9a-fA-F]{64}$/;
const STELLAR_KEY_RE = /^G[A-Z2-7]{55}$/;
const NETWORKS = ['stellar:testnet', 'stellar:pubnet'] as const;

/**
 * Strict, exact XLM -> stroops conversion (integer math only).
 * Strings must be plain decimals with at most 7 fractional digits
 * (no sign, exponent, whitespace or junk suffix). Numbers must be finite,
 * non-negative and exactly representable at stroop precision, so float
 * drift (e.g. 0.1 + 0.2) is rejected instead of silently rounded.
 */
export function xlmToStroops(xlm: number | string): bigint {
  let text: string;
  if (typeof xlm === 'string') {
    text = xlm;
  } else if (typeof xlm === 'number' && Number.isFinite(xlm) && xlm >= 0 && xlm < 1e15) {
    text = xlm.toFixed(7);
    if (Number(text) !== xlm) {
      throw new Error(`Invalid XLM amount (sub-stroop precision): ${xlm}`);
    }
  } else {
    throw new Error(`Invalid XLM amount: ${String(xlm)}`);
  }
  if (!DECIMAL_XLM_RE.test(text)) {
    throw new Error(`Invalid XLM amount: ${String(xlm)}`);
  }
  const [whole, frac = ''] = text.split('.');
  const stroops = BigInt(whole) * BigInt(STROOPS_PER_XLM) + BigInt(frac.padEnd(7, '0'));
  if (stroops > MAX_STROOPS) {
    throw new Error(`XLM amount out of range: ${String(xlm)}`);
  }
  return stroops;
}

export function stroopsToXlm(stroops: bigint | string | number): string {
  let value: bigint;
  if (typeof stroops === 'bigint') {
    value = stroops;
  } else if (typeof stroops === 'string' && /^\d+$/.test(stroops)) {
    value = BigInt(stroops);
  } else if (typeof stroops === 'number' && Number.isSafeInteger(stroops)) {
    value = BigInt(stroops);
  } else {
    throw new Error(`Invalid stroops value: ${String(stroops)}`);
  }
  if (value < 0n) {
    throw new Error(`Invalid stroops value: ${String(stroops)}`);
  }
  const whole = value / BigInt(STROOPS_PER_XLM);
  const frac = (value % BigInt(STROOPS_PER_XLM)).toString().padStart(7, '0');
  return `${whole}.${frac}`;
}

/**
 * Deterministic canonical JSON serialization per RFC 8785 (JCS):
 * keys sorted by UTF-16 code unit, `undefined` object members omitted,
 * `undefined` array items serialized as `null`, non-finite numbers throw.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value);
    case 'number':
      if (!Number.isFinite(value)) {
        throw new TypeError('canonicalJson: non-finite numbers are not valid JSON');
      }
      return JSON.stringify(value);
    case 'object':
      break;
    default:
      throw new TypeError(`canonicalJson: unsupported value type ${typeof value}`);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(',')}}`;
}

export function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

/** Strict base64url (no padding, no foreign characters) + JSON decode. Throws on bad input. */
export function fromBase64Url<T = unknown>(encoded: string): T {
  if (typeof encoded !== 'string' || !/^[A-Za-z0-9_-]*$/.test(encoded) || encoded.length % 4 === 1) {
    throw new Error('Invalid base64url');
  }
  const decoded = Buffer.from(encoded, 'base64url').toString('utf8');
  return JSON.parse(decoded) as T;
}

/**
 * Format an HTTP 402 `WWW-Authenticate` header per Stellar MPP spec:
 * WWW-Authenticate: Payment id="...", realm="...", method="stellar", intent="charge", request="<base64url>"
 */
export function formatWwwAuthenticate(challenge: MppChallenge): string {
  const requestB64 = toBase64Url(canonicalJson(challenge.request));
  return [
    `Payment id="${challenge.id}"`,
    `realm="${challenge.realm}"`,
    `method="${challenge.method}"`,
    `intent="${challenge.intent}"`,
    `request="${requestB64}"`,
  ].join(', ');
}

export function parseWwwAuthenticate(header: string): MppChallenge | null {
  const params = parseSchemeParams(header);
  if (!params) return null;
  const { id, realm, method, intent, request: requestB64 } = params;
  if (!isValidChallengeId(id) || !realm || method !== 'stellar' || !requestB64) return null;
  if (intent !== 'charge' && intent !== 'session') return null;
  const request = decodeObject(requestB64);
  if (!request || !isValidPaymentRequest(request)) return null;
  return { id, realm, method: 'stellar', intent, request: request as unknown as MppPaymentRequest };
}

/**
 * Format an `Authorization: Payment credential="<base64url>"` header.
 */
export function formatAuthorizationHeader(credential: MppCredential): string {
  return `Payment credential="${toBase64Url(canonicalJson(credential))}"`;
}

export function parseAuthorizationHeader(header: string | undefined): MppCredential | null {
  const params = header ? parseSchemeParams(header) : null;
  if (!params?.credential) return null;
  const c = decodeObject(params.credential);
  if (!c) return null;
  if (
    !isValidChallengeId(c.challengeId) ||
    typeof c.txHash !== 'string' ||
    !TX_HASH_RE.test(c.txHash) ||
    !isStellarKey(c.payer) ||
    !isNetwork(c.network) ||
    (c.intent !== 'charge' && c.intent !== 'session') ||
    (c.sessionId !== undefined && !isNonEmptyString(c.sessionId))
  ) {
    return null;
  }
  return c as unknown as MppCredential;
}

/**
 * Format a `Payment-Receipt: receipt="<base64url>"` header.
 */
export function formatPaymentReceiptHeader(receipt: MppReceipt): string {
  return `receipt="${toBase64Url(canonicalJson(receipt))}"`;
}

export function parsePaymentReceiptHeader(header: string | undefined): MppReceipt | null {
  if (!header) return null;
  const params = parseAuthParams(header.trim());
  if (!params?.receipt) return null;
  const r = decodeObject(params.receipt);
  if (!r) return null;
  if (
    r.status !== 'settled' ||
    !isValidChallengeId(r.challengeId) ||
    typeof r.txHash !== 'string' ||
    !TX_HASH_RE.test(r.txHash) ||
    !isStellarKey(r.payer) ||
    !isStellarKey(r.recipient) ||
    typeof r.amount !== 'string' ||
    !DECIMAL_XLM_RE.test(r.amount) ||
    !isNonEmptyString(r.asset) ||
    !isNetwork(r.network) ||
    (r.ledger !== undefined && !(Number.isSafeInteger(r.ledger) && (r.ledger as number) > 0)) ||
    !isNonEmptyString(r.settledAt) ||
    typeof r.explorerUrl !== 'string'
  ) {
    return null;
  }
  return r as unknown as MppReceipt;
}

/** True when the challenge's `expiresAt` (unix seconds) is at or before `nowSeconds`. */
export function isChallengeExpired(
  challenge: Pick<MppChallenge, 'request'>,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  const exp = challenge.request?.expiresAt;
  return !Number.isFinite(exp) || !Number.isFinite(nowSeconds) || exp <= nowSeconds;
}

/**
 * Challenge id <-> Stellar `Memo.text` binding: the on-chain memo must equal the
 * challenge id exactly (and fit the 28-byte Memo.text limit). Fail-closed.
 */
export function challengeMemoMatches(challengeId: unknown, memoText: unknown): boolean {
  return (
    isValidChallengeId(challengeId) &&
    typeof memoText === 'string' &&
    memoText === challengeId &&
    Buffer.byteLength(memoText, 'utf8') <= MAX_MEMO_TEXT_BYTES
  );
}

/**
 * Evaluate whether an autonomous AI agent is allowed to settle a given MPP charge
 * under its human-configured spending policy (mirrors contracts/agent-vault/src/lib.rs).
 */
export function evaluateSpendingPolicy(
  policy: AgentSpendingPolicy,
  amountXlm: number
): PolicyEvaluationResult {
  const fail = (
    code: NonNullable<PolicyEvaluationResult['code']>,
    reason: string,
    remainingStroops = 0n
  ): PolicyEvaluationResult => ({
    allowed: false,
    code,
    reason,
    remainingBudgetXlm: Number(stroopsToXlm(remainingStroops)),
  });

  // Fail closed on any malformed policy value (NaN/Infinity/negative/sub-stroop/missing).
  let perCall: bigint;
  let budget: bigint;
  let spent: bigint;
  try {
    perCall = xlmToStroops(policy.maxPerCallXlm);
    budget = xlmToStroops(policy.maxSessionBudgetXlm);
    spent = xlmToStroops(policy.spentXlm);
  } catch {
    return fail('INVALID_POLICY', 'Spending policy caps are missing or malformed.');
  }
  const remaining = budget > spent ? budget - spent : 0n;

  if (policy.active !== true) {
    return fail(
      'AGENT_REVOKED',
      'Agent spending authority has been revoked by owner kill-switch.',
      remaining
    );
  }

  let amount: bigint;
  try {
    amount = xlmToStroops(amountXlm);
  } catch {
    return fail('INVALID_AMOUNT', 'Requested charge amount is malformed.', remaining);
  }
  if (amount <= 0n) {
    return fail('INVALID_AMOUNT', 'Requested charge amount must be greater than zero.', remaining);
  }

  if (amount > perCall) {
    return fail(
      'EXCEEDS_PER_CALL_CAP',
      `Charge of ${amountXlm} XLM exceeds per-call cap of ${policy.maxPerCallXlm} XLM.`,
      remaining
    );
  }

  if (spent + amount > budget) {
    return fail(
      'EXCEEDS_SESSION_BUDGET',
      `Charge of ${amountXlm} XLM exceeds remaining session budget (${stroopsToXlm(remaining)} XLM left).`,
      remaining
    );
  }

  return {
    allowed: true,
    remainingBudgetXlm: Number(stroopsToXlm(remaining - amount)),
  };
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function isValidChallengeId(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    CHALLENGE_ID_RE.test(v) &&
    Buffer.byteLength(v, 'utf8') <= MAX_MEMO_TEXT_BYTES
  );
}

function isStellarKey(v: unknown): v is string {
  return typeof v === 'string' && STELLAR_KEY_RE.test(v);
}

function isNetwork(v: unknown): boolean {
  return (NETWORKS as readonly unknown[]).includes(v);
}

function decodeObject(b64: string): Record<string, unknown> | null {
  try {
    const v = fromBase64Url<unknown>(b64);
    return v !== null && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function isValidPaymentRequest(r: Record<string, unknown>): boolean {
  if (
    typeof r.amount !== 'string' ||
    !DECIMAL_XLM_RE.test(r.amount) ||
    typeof r.amountStroops !== 'string' ||
    !/^[1-9]\d*$/.test(r.amountStroops) ||
    !isNonEmptyString(r.asset) ||
    !isStellarKey(r.recipient) ||
    !isNetwork(r.network) ||
    typeof r.description !== 'string' ||
    typeof r.endpoint !== 'string' ||
    !Number.isSafeInteger(r.expiresAt) ||
    (r.expiresAt as number) <= 0 ||
    (r.vaultContractId !== undefined && !isNonEmptyString(r.vaultContractId))
  ) {
    return false;
  }
  try {
    return xlmToStroops(r.amount) === BigInt(r.amountStroops);
  } catch {
    return false;
  }
}

/** Parses `Payment k="v", ...` (scheme required). Returns null on malformed/duplicate params. */
function parseSchemeParams(header: string): Record<string, string> | null {
  if (typeof header !== 'string') return null;
  const trimmed = header.trim();
  if (!trimmed.startsWith('Payment ')) return null;
  return parseAuthParams(trimmed.slice('Payment '.length));
}

function parseAuthParams(input: string): Record<string, string> | null {
  const result: Record<string, string> = Object.create(null);
  const re = /\s*([a-zA-Z0-9_-]+)="([^"]*)"\s*(?:,|$)/y;
  let pos = 0;
  const text = input.trim();
  if (!text) return null;
  while (pos < text.length) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m) return null;
    if (m[1] in result) return null; // duplicate param
    result[m[1]] = m[2];
    pos = re.lastIndex;
  }
  return result;
}
