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
    | 'INVALID_AMOUNT'
    | 'EXCEEDS_PER_CALL_CAP'
    | 'EXCEEDS_SESSION_BUDGET';
  remainingBudgetXlm: number;
}

export const STROOPS_PER_XLM = 10_000_000;

export function xlmToStroops(xlm: number | string): bigint {
  const num = typeof xlm === 'string' ? Number.parseFloat(xlm) : xlm;
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid XLM amount: ${xlm}`);
  }
  return BigInt(Math.round(num * STROOPS_PER_XLM));
}

export function stroopsToXlm(stroops: bigint | string | number): string {
  const value = typeof stroops === 'bigint' ? stroops : BigInt(stroops);
  const whole = value / BigInt(STROOPS_PER_XLM);
  const frac = (value % BigInt(STROOPS_PER_XLM)).toString().padStart(7, '0');
  return `${whole}.${frac}`;
}

/**
 * Deterministic canonical JSON serialization (JCS-compatible key ordering)
 * for signing/hashing and base64url transport in MPP headers.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>)
    .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
    .sort();
  const entries = keys.map(
    (k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`
  );
  return `{${entries.join(',')}}`;
}

export function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

export function fromBase64Url<T = unknown>(encoded: string): T {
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
  if (!header || !header.trim().startsWith('Payment ')) {
    return null;
  }
  const params = parseAuthParams(header.trim().slice('Payment '.length));
  if (!params.id || !params.realm || !params.method || !params.intent || !params.request) {
    return null;
  }
  if (params.method !== 'stellar') {
    return null;
  }
  const request = fromBase64Url<MppPaymentRequest>(params.request);
  return {
    id: params.id,
    realm: params.realm,
    method: 'stellar',
    intent: params.intent === 'session' ? 'session' : 'charge',
    request,
  };
}

/**
 * Format an `Authorization: Payment credential="<base64url>"` header.
 */
export function formatAuthorizationHeader(credential: MppCredential): string {
  return `Payment credential="${toBase64Url(canonicalJson(credential))}"`;
}

export function parseAuthorizationHeader(header: string | undefined): MppCredential | null {
  if (!header || !header.trim().startsWith('Payment ')) {
    return null;
  }
  const params = parseAuthParams(header.trim().slice('Payment '.length));
  if (!params.credential) {
    return null;
  }
  try {
    const parsed = fromBase64Url<MppCredential>(params.credential);
    if (!parsed.challengeId || !parsed.txHash || !parsed.payer) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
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
  if (!params.receipt) return null;
  try {
    return fromBase64Url<MppReceipt>(params.receipt);
  } catch {
    return null;
  }
}

/**
 * Evaluate whether an autonomous AI agent is allowed to settle a given MPP charge
 * under its human-configured spending policy (mirrors contracts/agent-vault/src/lib.rs).
 */
export function evaluateSpendingPolicy(
  policy: AgentSpendingPolicy,
  amountXlm: number
): PolicyEvaluationResult {
  const remaining = Math.max(0, Number((policy.maxSessionBudgetXlm - policy.spentXlm).toFixed(7)));

  if (!policy.active) {
    return {
      allowed: false,
      code: 'AGENT_REVOKED',
      reason: 'Agent spending authority has been revoked by owner kill-switch.',
      remainingBudgetXlm: remaining,
    };
  }

  if (!Number.isFinite(amountXlm) || amountXlm <= 0) {
    return {
      allowed: false,
      code: 'INVALID_AMOUNT',
      reason: 'Requested charge amount must be greater than zero.',
      remainingBudgetXlm: remaining,
    };
  }

  if (amountXlm > policy.maxPerCallXlm) {
    return {
      allowed: false,
      code: 'EXCEEDS_PER_CALL_CAP',
      reason: `Charge of ${amountXlm} XLM exceeds per-call cap of ${policy.maxPerCallXlm} XLM.`,
      remainingBudgetXlm: remaining,
    };
  }

  if (Number((policy.spentXlm + amountXlm).toFixed(7)) > policy.maxSessionBudgetXlm) {
    return {
      allowed: false,
      code: 'EXCEEDS_SESSION_BUDGET',
      reason: `Charge of ${amountXlm} XLM exceeds remaining session budget (${remaining} XLM left).`,
      remainingBudgetXlm: remaining,
    };
  }

  return {
    allowed: true,
    remainingBudgetXlm: Number((remaining - amountXlm).toFixed(7)),
  };
}

function parseAuthParams(input: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    result[match[1]] = match[2];
  }
  return result;
}
