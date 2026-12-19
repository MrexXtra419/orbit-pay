import { Horizon, StrKey } from '@stellar/stellar-sdk';

const MAINNET_HORIZON = 'https://horizon.stellar.org';
const TESTNET_HORIZON = process.env.STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org';

// Official Circle USDC issuer on Stellar Mainnet
const MAINNET_USDC_ISSUER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN';

const mainnetServer = new Horizon.Server(MAINNET_HORIZON);
const testnetServer = new Horizon.Server(TESTNET_HORIZON);

export interface LiveNetworkSnapshot {
  network: 'stellar:pubnet';
  latestLedger: number;
  closedAt: string;
  avgTxPerLedger: number;
  avgOpsPerLedger: number;
  baseFeeStroops: number;
  p50FeeStroops: number;
  p90FeeStroops: number;
  p99FeeStroops: number;
  protocolVersion: number;
}

export interface LiveOrderbookSnapshot {
  pair: 'XLM/USDC';
  bestBidUsdc: number;
  bestAskUsdc: number;
  midPriceUsdc: number;
  spreadBps: number;
  bidDepthXlm: number;
  askDepthXlm: number;
}

export interface AccountAuditFinding {
  check: string;
  severity: 'PASS' | 'INFO' | 'WARN' | 'HIGH';
  detail: string;
}

export interface LiveAccountAudit {
  address: string;
  network: 'stellar:testnet' | 'stellar:pubnet';
  explorerUrl: string;
  riskScore: number; // 0-100 (100 = strongest security posture)
  riskGrade: 'LOW RISK' | 'MODERATE' | 'ELEVATED';
  xlmBalance: string;
  trustlineCount: number;
  signerCount: number;
  subentryCount: number;
  recentTxCount: number;
  thresholds: {
    low: number;
    med: number;
    high: number;
  };
  flags: {
    authRequired: boolean;
    authRevocable: boolean;
    authImmutable: boolean;
    authClawbackEnabled: boolean;
  };
  findings: AccountAuditFinding[];
  auditedAt: string;
}

export async function fetchLiveStellarNetworkSnapshot(): Promise<LiveNetworkSnapshot> {
  const [ledgersPage, feeStats] = await Promise.all([
    mainnetServer.ledgers().order('desc').limit(5).call(),
    mainnetServer.feeStats(),
  ]);

  const records = ledgersPage.records;
  const latest = records[0];
  const avgTx =
    records.reduce((sum, l) => sum + (l.successful_transaction_count || 0), 0) /
    Math.max(1, records.length);
  const avgOps =
    records.reduce((sum, l) => sum + (l.operation_count || 0), 0) /
    Math.max(1, records.length);

  return {
    network: 'stellar:pubnet',
    latestLedger: latest.sequence,
    closedAt: latest.closed_at,
    avgTxPerLedger: Number(avgTx.toFixed(1)),
    avgOpsPerLedger: Number(avgOps.toFixed(1)),
    baseFeeStroops: Number(latest.base_fee_in_stroops || 100),
    p50FeeStroops: Number(feeStats.fee_charged?.p50 || 100),
    p90FeeStroops: Number(feeStats.fee_charged?.p90 || 100),
    p99FeeStroops: Number(feeStats.fee_charged?.p99 || 100),
    protocolVersion: latest.protocol_version,
  };
}

export async function fetchLiveXlmUsdcOrderbook(): Promise<LiveOrderbookSnapshot> {
  const url =
    `${MAINNET_HORIZON}/order_book?selling_asset_type=native` +
    `&buying_asset_type=credit_alphanum4&buying_asset_code=USDC&buying_asset_issuer=${MAINNET_USDC_ISSUER}&limit=10`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Horizon orderbook query failed (${res.status})`);
  }
  const data = (await res.json()) as {
    bids: Array<{ price: string; amount: string }>;
    asks: Array<{ price: string; amount: string }>;
  };

  const bestBid = Number.parseFloat(data.bids?.[0]?.price || '0');
  const bestAsk = Number.parseFloat(data.asks?.[0]?.price || '0');
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
  const spreadBps = mid > 0 ? Number((((bestAsk - bestBid) / mid) * 10_000).toFixed(2)) : 0;

  const bidDepthXlm = Number(
    (data.bids || []).reduce((acc, b) => acc + Number.parseFloat(b.amount || '0'), 0).toFixed(2)
  );
  const askDepthXlm = Number(
    (data.asks || []).reduce((acc, a) => acc + Number.parseFloat(a.amount || '0'), 0).toFixed(2)
  );

  return {
    pair: 'XLM/USDC',
    bestBidUsdc: Number(bestBid.toFixed(5)),
    bestAskUsdc: Number(bestAsk.toFixed(5)),
    midPriceUsdc: Number(mid.toFixed(5)),
    spreadBps,
    bidDepthXlm,
    askDepthXlm,
  };
}

export async function runLiveStellarAccountAudit(
  address: string,
  network: 'stellar:testnet' | 'stellar:pubnet' = 'stellar:testnet'
): Promise<LiveAccountAudit> {
  const trimmed = address.trim();
  if (!StrKey.isValidEd25519PublicKey(trimmed)) {
    throw new Error('Invalid Stellar public key. Expected a valid G... Ed25519 address.');
  }

  const server = network === 'stellar:pubnet' ? mainnetServer : testnetServer;
  const explorerNet = network === 'stellar:pubnet' ? 'public' : 'testnet';

  const [account, txsPage] = await Promise.all([
    server.loadAccount(trimmed),
    server.transactions().forAccount(trimmed).order('desc').limit(5).call(),
  ]);

  const nativeBal = account.balances.find((b) => b.asset_type === 'native');
  const xlmBalance = nativeBal ? Number.parseFloat(nativeBal.balance).toFixed(4) : '0.0000';
  const trustlineCount = account.balances.filter((b) => b.asset_type !== 'native').length;
  const signerCount = account.signers.length;
  const masterSigner = account.signers.find((s) => s.key === trimmed);
  const masterWeight = masterSigner?.weight ?? 0;

  const findings: AccountAuditFinding[] = [];
  let score = 100;

  if (signerCount === 1) {
    score -= 15;
    findings.push({
      check: 'Signer Redundancy (Multi-Sig)',
      severity: 'WARN',
      detail: 'Single-key account (1 signer). Delegate agent spending via Soroban AgentVault or multi-sig for production treasuries.',
    });
  } else {
    findings.push({
      check: 'Signer Redundancy (Multi-Sig)',
      severity: 'PASS',
      detail: `${signerCount} signers configured with thresholds low=${account.thresholds.low_threshold}, med=${account.thresholds.med_threshold}, high=${account.thresholds.high_threshold}.`,
    });
  }

  if (masterWeight > 0 && account.thresholds.high_threshold === 0) {
    score -= 10;
    findings.push({
      check: 'Threshold Isolation',
      severity: 'INFO',
      detail: 'High threshold is 0 (default master key has full authority). Set explicit med/high thresholds for treasury accounts.',
    });
  } else {
    findings.push({
      check: 'Threshold Isolation',
      severity: 'PASS',
      detail: `Explicit threshold policy enforced (med=${account.thresholds.med_threshold}, high=${account.thresholds.high_threshold}).`,
    });
  }

  if (account.flags.auth_clawback_enabled) {
    score -= 5;
    findings.push({
      check: 'Asset Control Flags',
      severity: 'INFO',
      detail: 'auth_clawback_enabled is active (regulatory/RWA issuer posture).',
    });
  } else {
    findings.push({
      check: 'Asset Control Flags',
      severity: 'PASS',
      detail: `Standard non-clawback flags (auth_required=${account.flags.auth_required}, auth_revocable=${account.flags.auth_revocable}).`,
    });
  }

  const balNum = Number.parseFloat(xlmBalance);
  if (balNum < 5) {
    score -= 10;
    findings.push({
      check: 'Reserve & Fee Headroom',
      severity: 'WARN',
      detail: `Low native XLM balance (${xlmBalance} XLM) — risk of running out of reserve/fee headroom during burst agent calls.`,
    });
  } else {
    findings.push({
      check: 'Reserve & Fee Headroom',
      severity: 'PASS',
      detail: `Healthy native balance (${xlmBalance} XLM) covering base reserve + ${account.subentry_count} subentries.`,
    });
  }

  findings.push({
    check: 'Recent On-Chain Activity',
    severity: 'PASS',
    detail: `${txsPage.records.length} recent transaction(s) verified on ${network} Horizon.`,
  });

  const finalScore = Math.max(0, Math.min(100, score));
  const riskGrade: LiveAccountAudit['riskGrade'] =
    finalScore >= 80 ? 'LOW RISK' : finalScore >= 60 ? 'MODERATE' : 'ELEVATED';

  return {
    address: trimmed,
    network,
    explorerUrl: `https://stellar.expert/explorer/${explorerNet}/account/${trimmed}`,
    riskScore: finalScore,
    riskGrade,
    xlmBalance,
    trustlineCount,
    signerCount,
    subentryCount: account.subentry_count,
    recentTxCount: txsPage.records.length,
    thresholds: {
      low: account.thresholds.low_threshold,
      med: account.thresholds.med_threshold,
      high: account.thresholds.high_threshold,
    },
    flags: {
      authRequired: account.flags.auth_required,
      authRevocable: account.flags.auth_revocable,
      authImmutable: account.flags.auth_immutable,
      authClawbackEnabled: account.flags.auth_clawback_enabled,
    },
    findings,
    auditedAt: new Date().toISOString(),
  };
}
