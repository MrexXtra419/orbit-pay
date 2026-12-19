export interface AgentPolicy {
  agentPublicKey: string;
  label: string;
  maxPerCallXlm: number;
  maxSessionBudgetXlm: number;
  spentXlm: number;
  active: boolean;
  callsCount: number;
  updatedAt: string;
}

export interface AgentState {
  publicKey: string;
  balanceXlm: string;
  explorerUrl: string;
  policy: AgentPolicy;
  canTestReplay?: boolean;
}

export interface MppReceipt {
  status: 'settled';
  challengeId: string;
  txHash: string;
  payer: string;
  recipient: string;
  amount: string;
  asset: string;
  network: string;
  ledger?: number;
  settledAt: string;
  explorerUrl: string;
}

export interface GatewayStatus {
  name: string;
  network: string;
  protocol: string;
  merchantPublicKey: string;
  merchantBalanceXlm: string;
  merchantExplorerUrl: string;
  vaultContractId: string | null;
  stats: {
    totalCallsSettled: number;
    totalSettledXlm: string;
    activeAgents: number;
  };
  receipts: MppReceipt[];
}

export interface WireStep {
  step: string;
  status: number | string;
  detail: Record<string, unknown>;
}

export interface LiveAuditData {
  address: string;
  network: string;
  explorerUrl: string;
  riskScore: number;
  riskGrade: string;
  xlmBalance: string;
  trustlineCount: number;
  signerCount: number;
  subentryCount: number;
  recentTxCount: number;
  findings: Array<{ check: string; severity: string; detail: string }>;
}

export interface RunResult {
  status: string;
  code?: string;
  reason?: string;
  balanceXlm?: string;
  policy?: AgentPolicy;
  canTestReplay?: boolean;
  receipt?: MppReceipt;
  data?: {
    service?: string;
    dataSource?: string;
    insights?: string[];
    network?: {
      latestLedger: number;
      protocolVersion: number;
      avgTxPerLedger: number;
      p50FeeStroops: number;
      p90FeeStroops: number;
    };
    orderbook?: {
      pair: string;
      midPriceUsdc: number;
      bestBidUsdc: number;
      bestAskUsdc: number;
      spreadBps: number;
    };
    audit?: LiveAuditData;
    content?: string;
    [key: string]: unknown;
  };
  wireTrace: WireStep[];
}
