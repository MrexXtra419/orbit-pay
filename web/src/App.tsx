import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Terminal,
  Wallet,
  Zap,
} from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

interface AgentPolicy {
  agentPublicKey: string;
  label: string;
  maxPerCallXlm: number;
  maxSessionBudgetXlm: number;
  spentXlm: number;
  active: boolean;
  callsCount: number;
  updatedAt: string;
}

interface AgentState {
  publicKey: string;
  balanceXlm: string;
  explorerUrl: string;
  policy: AgentPolicy;
  canTestReplay?: boolean;
}

interface MppReceipt {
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

interface GatewayStatus {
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

interface WireStep {
  step: string;
  status: number | string;
  detail: Record<string, unknown>;
}

interface LiveAuditData {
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

interface RunResult {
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

function shortKey(key: string): string {
  if (!key || key.length < 12) return key || 'Initializing...';
  return `${key.slice(0, 6)}...${key.slice(-6)}`;
}

const SDK_SNIPPET = `import express from 'express';
import { createMppMiddleware, MppGatewayStore } from '@orbit-pay/server';

const app = express();
const store = new MppGatewayStore(process.env.MPP_SECRET_KEY);

// Protect ANY AI or data route with Stellar HTTP 402 in 3 lines:
app.post('/api/v1/inference', createMppMiddleware({
  store,
  amountXlm: 0.25,
  intent: 'charge',
  description: 'Metered AI Inference Call',
  getRecipient: () => process.env.STELLAR_RECIPIENT_PUBLIC_KEY!,
}), (req, res) => {
  res.json({ ok: true, receipt: res.locals.mppReceipt });
});`;

export function App() {
  const [gateway, setGateway] = useState<GatewayStatus | null>(null);
  const [agent, setAgent] = useState<AgentState | null>(null);
  const [maxPerCallInput, setMaxPerCallInput] = useState('0.50');
  const [maxBudgetInput, setMaxBudgetInput] = useState('2.00');
  const [auditTarget, setAuditTarget] = useState('');
  const [auditNetwork, setAuditNetwork] = useState<'stellar:testnet' | 'stellar:pubnet'>('stellar:testnet');
  const [activeTab, setActiveTab] = useState<'data' | 'wire' | 'sdk'>('data');
  const [copiedSdk, setCopiedSdk] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const [streamChunks, setStreamChunks] = useState<
    Array<{ chunk: number; content: string; txHash: string; explorerUrl: string }>
  >([]);

  const fetchGatewayStatus = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/status'));
      if (res.ok) {
        const data = (await res.json()) as GatewayStatus;
        setGateway(data);
      }
    } catch {
      // Server may still be booting
    }
  }, []);

  useEffect(() => {
    fetchGatewayStatus();
    const timer = setInterval(fetchGatewayStatus, 8000);
    return () => clearInterval(timer);
  }, [fetchGatewayStatus]);

  async function handleProvisionAgent() {
    setBusy('provision');
    setBanner(null);
    try {
      const res = await fetch(apiUrl('/api/agent/provision'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: 'Orbit Autonomous AI Agent',
          maxPerCallXlm: Number.parseFloat(maxPerCallInput) || 0.5,
          maxSessionBudgetXlm: Number.parseFloat(maxBudgetInput) || 2.0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to provision Testnet agent');

      setAgent(data as AgentState);
      if (!auditTarget) setAuditTarget(data.publicKey);
      setBanner({
        kind: 'success',
        text: `Funded real Stellar Testnet agent (${shortKey(data.publicKey)}) with ${data.balanceXlm} XLM via Friendbot.`,
      });
      await fetchGatewayStatus();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  async function handleUpdatePolicy(overrides?: { active?: boolean; resetSpent?: boolean }) {
    if (!agent) return;
    setBusy('policy');
    setBanner(null);
    try {
      const res = await fetch(apiUrl(`/api/agent/${agent.publicKey}/policy`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          maxPerCallXlm: Number.parseFloat(maxPerCallInput),
          maxSessionBudgetXlm: Number.parseFloat(maxBudgetInput),
          ...overrides,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Policy update failed');
      setAgent((prev) => (prev ? { ...prev, policy: data.policy } : prev));
      setBanner({
        kind: 'success',
        text:
          overrides?.active === false
            ? 'Kill-switch activated: Agent spending authority revoked.'
            : overrides?.active === true
              ? 'Agent spending authority re-enabled.'
              : 'Spending-cap policy updated.',
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  async function runSingleCall(endpoint: string, payload: Record<string, unknown>, label: string) {
    if (!agent) {
      setBanner({ kind: 'error', text: 'Provision a Testnet Agent Wallet first (Step 1).' });
      return;
    }
    setBusy(endpoint);
    setBanner(null);
    try {
      const res = await fetch(apiUrl(`/api/agent/${agent.publicKey}/run`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, payload }),
      });
      const result = (await res.json()) as RunResult;
      setLastRun(result);
      setActiveTab(result.status === 'policy_blocked' ? 'wire' : 'data');

      if (result.policy) {
        setAgent((prev) =>
          prev
            ? {
                ...prev,
                balanceXlm: result.balanceXlm ?? prev.balanceXlm,
                policy: result.policy!,
                canTestReplay: result.canTestReplay ?? prev.canTestReplay,
              }
            : prev
        );
      }

      if (result.status === 'policy_blocked') {
        setBanner({
          kind: 'error',
          text: `Policy Guard Blocked ${label}: ${result.reason}`,
        });
      } else if (res.ok && result.receipt) {
        setBanner({
          kind: 'success',
          text: `${label} settled ${result.receipt.amount} XLM on Stellar Testnet (Ledger #${result.receipt.ledger ?? 'live'}).`,
        });
      } else {
        setBanner({ kind: 'error', text: (result as { error?: string }).error || 'Call failed' });
      }
      await fetchGatewayStatus();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  async function handleReplayAttackTest() {
    if (!agent) return;
    setBusy('replay');
    setBanner(null);
    try {
      const res = await fetch(apiUrl(`/api/agent/${agent.publicKey}/replay-test`), {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Replay test failed');
      setLastRun({
        status: data.status,
        wireTrace: data.wireTrace,
      });
      setActiveTab('wire');
      setBanner({
        kind: 'success',
        text: `Replay Attack Defeated (HTTP ${data.httpStatus}): ${data.body?.message || 'Duplicate settlement blocked.'}`,
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  async function handleStreamInference() {
    if (!agent) {
      setBanner({ kind: 'error', text: 'Provision a Testnet Agent Wallet first (Step 1).' });
      return;
    }
    setBusy('stream');
    setBanner(null);
    setStreamChunks([]);

    try {
      for (let i = 1; i <= 3; i += 1) {
        const res = await fetch(apiUrl(`/api/agent/${agent.publicKey}/run`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: '/api/ai/stream-chunk',
            payload: { chunkIndex: i },
          }),
        });
        const result = (await res.json()) as RunResult;
        setLastRun(result);

        if (result.policy) {
          setAgent((prev) =>
            prev
              ? {
                  ...prev,
                  balanceXlm: result.balanceXlm ?? prev.balanceXlm,
                  policy: result.policy!,
                  canTestReplay: result.canTestReplay ?? prev.canTestReplay,
                }
              : prev
          );
        }

        if (result.status === 'policy_blocked') {
          setActiveTab('wire');
          setBanner({ kind: 'error', text: `Stream stopped at chunk ${i}: ${result.reason}` });
          break;
        }

        if (!res.ok || !result.receipt) {
          throw new Error((result as { error?: string }).error || `Stream chunk ${i} failed`);
        }

        setStreamChunks((prev) => [
          ...prev,
          {
            chunk: i,
            content: String(result.data?.content || ''),
            txHash: result.receipt!.txHash,
            explorerUrl: result.receipt!.explorerUrl,
          },
        ]);
        await fetchGatewayStatus();
      }
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  function handleCopySdk() {
    navigator.clipboard?.writeText(SDK_SNIPPET);
    setCopiedSdk(true);
    setTimeout(() => setCopiedSdk(false), 1800);
  }

  const budgetPct = agent
    ? Math.min(
        100,
        Math.round((agent.policy.spentXlm / Math.max(agent.policy.maxSessionBudgetXlm, 0.0001)) * 100)
      )
    : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={21} />
          </div>
          <div>
            <h1>
              OrbitPay <span className="badge">MPP / HTTP 402</span>
            </h1>
            <p>Autonomous AI Agent Micropayment Gateway &amp; Soroban Spending-Cap Vault on Stellar</p>
          </div>
        </div>

        <div className="status-pills">
          <span className="pill">
            <span className="dot" />
            Network: <strong>stellar:testnet</strong>
          </span>
          <span className="pill">
            Merchant:{' '}
            {gateway?.merchantPublicKey ? (
              <a href={gateway.merchantExplorerUrl} target="_blank" rel="noreferrer" className="mono">
                {shortKey(gateway.merchantPublicKey)} <ExternalLink size={11} />
              </a>
            ) : (
              <strong>Booting...</strong>
            )}
          </span>
          <span className="pill">
            Settled: <strong>{gateway?.stats.totalSettledXlm ?? '0.0000'} XLM</strong> (
            {gateway?.stats.totalCallsSettled ?? 0} calls)
          </span>
          {gateway?.vaultContractId && (
            <span className="pill">
              Soroban Vault:{' '}
              <a
                href={`https://stellar.expert/explorer/testnet/contract/${gateway.vaultContractId}`}
                target="_blank"
                rel="noreferrer"
                className="mono"
              >
                {shortKey(gateway.vaultContractId)} <ExternalLink size={11} />
              </a>
            </span>
          )}
        </div>
      </header>

      <div className="security-strip">
        <span className="sec-chip">
          <Lock size={13} /> HMAC-SHA256 Signed 402 Challenges
        </span>
        <span className="sec-chip">
          <ShieldCheck size={13} /> Horizon Memo + Amount + Recipient Verification
        </span>
        <span className="sec-chip">
          <Shield size={13} /> Single-Use Replay Lock (HTTP 409)
        </span>
        <span className="sec-chip">
          <Activity size={13} /> Live Mainnet Telemetry &amp; On-Chain Account Auditor
        </span>
      </div>

      {banner && <div className={`banner ${banner.kind}`}>{banner.text}</div>}

      <div className="grid-main">
        {/* LEFT COLUMN: Agent Wallet & Spending-Cap Policy */}
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Wallet size={17} /> 1. Autonomous Agent Wallet
              </h2>
              <span className={`badge ${agent ? 'ok' : ''}`}>
                {agent ? 'TESTNET LIVE' : 'NOT FUNDED'}
              </span>
            </div>

            {!agent ? (
              <>
                <p className="muted" style={{ fontSize: '0.83rem', marginTop: 0 }}>
                  Provision a real Stellar Testnet keypair funded with 10,000 Testnet XLM via
                  Friendbot. Every call settles a real transaction verifiable on Stellar Expert.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={handleProvisionAgent}
                  disabled={busy !== null}
                >
                  <Sparkles size={16} />
                  {busy === 'provision'
                    ? 'Funding via Stellar Friendbot...'
                    : '1-Click Fund Testnet Agent Wallet'}
                </button>
              </>
            ) : (
              <div>
                <div className="kv-row">
                  <span className="muted">Public Key</span>
                  <a href={agent.explorerUrl} target="_blank" rel="noreferrer" className="mono">
                    {shortKey(agent.publicKey)} <ExternalLink size={11} />
                  </a>
                </div>
                <div className="kv-row">
                  <span className="muted">Live Testnet Balance</span>
                  <strong className="mono">{agent.balanceXlm} XLM</strong>
                </div>
                <div className="kv-row">
                  <span className="muted">Delegated Spend</span>
                  <strong className="mono">
                    {agent.policy.spentXlm.toFixed(2)} / {agent.policy.maxSessionBudgetXlm.toFixed(2)} XLM
                  </strong>
                </div>

                <div className="progress-track" aria-label="Session budget usage">
                  <div
                    className={`progress-fill ${budgetPct >= 80 ? 'near-limit' : ''}`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                  <span className="muted">{budgetPct}% of session budget used</span>
                  <span className="muted">{agent.policy.callsCount} calls settled</span>
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Shield size={17} /> 2. Spending-Cap Policy Guard
              </h2>
              <span className={`badge ${agent?.policy.active === false ? 'danger' : 'ok'}`}>
                {agent?.policy.active === false ? 'REVOKED' : 'ENFORCED'}
              </span>
            </div>

            <p className="muted" style={{ fontSize: '0.79rem', marginTop: 0 }}>
              Mirrors <span className="mono">contracts/agent-vault/src/lib.rs</span>: blocks
              overspending before XDR signing and supports instant owner revocation.
            </p>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="per-call-cap">Max Per Call (XLM)</label>
                <input
                  id="per-call-cap"
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={maxPerCallInput}
                  onChange={(e) => setMaxPerCallInput(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="session-budget">Session Budget (XLM)</label>
                <input
                  id="session-budget"
                  type="number"
                  step="0.25"
                  min="0.10"
                  value={maxBudgetInput}
                  onChange={(e) => setMaxBudgetInput(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                disabled={!agent || busy !== null}
                onClick={() => handleUpdatePolicy()}
              >
                Update Caps
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!agent || busy !== null}
                onClick={() => handleUpdatePolicy({ resetSpent: true })}
                title="Reset cumulative session spend counter"
              >
                <RefreshCw size={14} /> Reset
              </button>
            </div>

            {agent && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-full ${agent.policy.active ? 'btn-danger' : 'btn-primary'}`}
                  disabled={busy !== null}
                  onClick={() => handleUpdatePolicy({ active: !agent.policy.active })}
                >
                  {agent.policy.active ? (
                    <>
                      <ShieldOff size={15} /> Revoke Agent (Kill-Switch)
                    </>
                  ) : (
                    <>
                      <Shield size={15} /> Re-Enable Agent Authority
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={!agent.canTestReplay || busy !== null}
                  onClick={handleReplayAttackTest}
                  title="Replays your last settled Authorization header to prove HTTP 409 double-spend rejection"
                >
                  <ShieldAlert size={15} />
                  {busy === 'replay' ? 'Testing Replay...' : 'Test Replay Attack Defense (409)'}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Paid MPP Playground, Inspector & Settlement Ledger */}
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Activity size={17} /> 3. Metered Stellar APIs (Live Mainnet &amp; Testnet Data)
              </h2>
              <span className="badge">ZERO MOCK DATA</span>
            </div>

            <div className="action-grid">
              <div className="endpoint-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge">intent: charge</span>
                    <span className="price-tag">0.25 XLM</span>
                  </div>
                  <h3 style={{ marginTop: 8 }}>Live Stellar Market Brief</h3>
                  <p>
                    Pulls live Mainnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX
                    orderbook spread.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={() =>
                    runSingleCall(
                      '/api/ai/analyze',
                      { prompt: 'Live Stellar Mainnet throughput & XLM/USDC liquidity' },
                      'Live Stellar Market Brief'
                    )
                  }
                >
                  <Play size={14} /> {busy === '/api/ai/analyze' ? 'Settling...' : 'Run Paid Call'}
                </button>
              </div>

              <div className="endpoint-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge">intent: session</span>
                    <span className="price-tag">3 × 0.10 XLM</span>
                  </div>
                  <h3 style={{ marginTop: 8 }}>Live Telemetry Stream</h3>
                  <p>
                    Meters 3 sequential real-time Stellar data chunks—each settled with its own
                    on-chain Testnet tx.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={handleStreamInference}
                >
                  <Radio size={14} /> {busy === 'stream' ? 'Streaming...' : 'Start Live Stream'}
                </button>
              </div>

              <div className="endpoint-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge warn">cap test / auditor</span>
                    <span className="price-tag">0.80 XLM</span>
                  </div>
                  <h3 style={{ marginTop: 8 }}>On-Chain Account Auditor</h3>
                  <p>
                    Audits any Stellar <span className="mono">G...</span> address (signers, thresholds,
                    flags). Exceeds 0.50 XLM default cap!
                  </p>
                  <div className="field" style={{ marginTop: 8 }}>
                    <input
                      aria-label="Stellar address to audit"
                      placeholder="Paste G... address (defaults to agent)"
                      value={auditTarget}
                      onChange={(e) => setAuditTarget(e.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginTop: 6 }}>
                    <select
                      aria-label="Target network"
                      value={auditNetwork}
                      onChange={(e) =>
                        setAuditNetwork(e.target.value as 'stellar:testnet' | 'stellar:pubnet')
                      }
                    >
                      <option value="stellar:testnet">Audit on Testnet</option>
                      <option value="stellar:pubnet">Audit on Mainnet</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={() =>
                    runSingleCall(
                      '/api/ai/deep-audit',
                      { target: auditTarget || agent?.publicKey, network: auditNetwork },
                      'On-Chain Account Auditor'
                    )
                  }
                >
                  <ShieldAlert size={14} />{' '}
                  {busy === '/api/ai/deep-audit' ? 'Auditing...' : 'Run Audit / Test Cap'}
                </button>
              </div>
            </div>

            {streamChunks.length > 0 && (
              <div className="stream-box">
                <div style={{ marginBottom: 6, color: 'var(--accent)', fontWeight: 600 }}>
                  Live Metered Stellar Telemetry Stream ({streamChunks.length}/3 chunks settled):
                </div>
                {streamChunks.map((c) => (
                  <div key={c.txHash} className="stream-line">
                    <div>{c.content}</div>
                    <div className="muted" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                      Verified Tx:{' '}
                      <a href={c.explorerUrl} target="_blank" rel="noreferrer">
                        {shortKey(c.txHash)} <ExternalLink size={10} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* TABBED INSPECTOR: Live Data | Wire Trace | Developer SDK */}
          <section className="card">
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'data'}
                className={`tab-btn ${activeTab === 'data' ? 'active' : ''}`}
                onClick={() => setActiveTab('data')}
              >
                <Activity size={14} /> Live API Output
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'wire'}
                className={`tab-btn ${activeTab === 'wire' ? 'active' : ''}`}
                onClick={() => setActiveTab('wire')}
              >
                <Terminal size={14} /> HTTP 402 Wire Trace
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'sdk'}
                className={`tab-btn ${activeTab === 'sdk' ? 'active' : ''}`}
                onClick={() => setActiveTab('sdk')}
              >
                <Code2 size={14} /> 3-Line Developer SDK
              </button>
            </div>

            {activeTab === 'data' && (
              <div>
                {!lastRun?.data ? (
                  <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>
                    Run any paid endpoint above to inspect live Stellar Mainnet telemetry, SDEX
                    orderbook depth, or a real on-chain account security audit.
                  </p>
                ) : lastRun.data.audit ? (
                  <div>
                    <div className="metric-grid">
                      <div className="metric-box">
                        <div className="label">Security Score</div>
                        <div className="value">{lastRun.data.audit.riskScore} / 100</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">Posture</div>
                        <div className="value">{lastRun.data.audit.riskGrade}</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">XLM Balance</div>
                        <div className="value">{lastRun.data.audit.xlmBalance}</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">Signers / Trustlines</div>
                        <div className="value">
                          {lastRun.data.audit.signerCount} / {lastRun.data.audit.trustlineCount}
                        </div>
                      </div>
                    </div>
                    <div className="finding-list">
                      {lastRun.data.audit.findings.map((f) => (
                        <div key={f.check} className="finding-row">
                          <div>
                            <strong>{f.check}</strong>
                            <div className="muted" style={{ marginTop: 2 }}>
                              {f.detail}
                            </div>
                          </div>
                          <span
                            className={`badge ${
                              f.severity === 'PASS'
                                ? 'ok'
                                : f.severity === 'WARN'
                                  ? 'warn'
                                  : ''
                            }`}
                          >
                            {f.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : lastRun.data.network && lastRun.data.orderbook ? (
                  <div>
                    <div className="metric-grid">
                      <div className="metric-box">
                        <div className="label">Mainnet Ledger</div>
                        <div className="value">#{lastRun.data.network.latestLedger}</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">XLM / USDC Mid</div>
                        <div className="value">${lastRun.data.orderbook.midPriceUsdc}</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">SDEX Spread</div>
                        <div className="value">{lastRun.data.orderbook.spreadBps} bps</div>
                      </div>
                      <div className="metric-box">
                        <div className="label">p90 Fee</div>
                        <div className="value">{lastRun.data.network.p90FeeStroops} stroops</div>
                      </div>
                    </div>
                    {lastRun.data.insights && (
                      <div className="finding-list">
                        {lastRun.data.insights.map((line) => (
                          <div key={line} className="finding-row">
                            <span>{line}</span>
                            <span className="badge ok">LIVE</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <pre className="code-block">{JSON.stringify(lastRun.data, null, 2)}</pre>
                )}
              </div>
            )}

            {activeTab === 'wire' && (
              <div>
                {!lastRun?.wireTrace?.length ? (
                  <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>
                    No wire trace yet. Trigger any endpoint or Replay Attack Test to inspect raw
                    HTTP 402 `WWW-Authenticate`, `Authorization: Payment`, and `Payment-Receipt`
                    headers.
                  </p>
                ) : (
                  <div className="trace-list">
                    {lastRun.wireTrace.map((item) => (
                      <div key={item.step} className="trace-step">
                        <div className="trace-step-head">
                          <span>{item.step}</span>
                          <span className="badge">{String(item.status)}</span>
                        </div>
                        <pre className="trace-json">{JSON.stringify(item.detail, null, 2)}</pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'sdk' && (
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <span className="muted" style={{ fontSize: '0.81rem' }}>
                    Drop OrbitPay MPP middleware into any Express/Node.js API to monetize endpoints
                    for AI agents in 3 lines:
                  </span>
                  <button type="button" className="btn btn-secondary" onClick={handleCopySdk}>
                    {copiedSdk ? <Check size={14} /> : <Copy size={14} />}
                    {copiedSdk ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="code-block">{SDK_SNIPPET}</pre>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Verified On-Chain Settlement Ledger</h2>
              <span className="badge">{gateway?.receipts.length ?? 0} RECEIPTS</span>
            </div>

            {!gateway || gateway.receipts.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.83rem', margin: 0 }}>
                No settled micropayments yet. Fund an agent wallet and run any paid call above to
                see real Stellar Testnet transactions appear here.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Challenge ID</th>
                      <th>Amount</th>
                      <th>Ledger</th>
                      <th>Payer</th>
                      <th>Proof</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gateway.receipts.map((r) => (
                      <tr key={r.txHash}>
                        <td className="mono">{r.challengeId}</td>
                        <td className="mono">
                          <strong>{r.amount} XLM</strong>
                        </td>
                        <td className="mono">#{r.ledger ?? 'live'}</td>
                        <td className="mono">{shortKey(r.payer)}</td>
                        <td>
                          <a href={r.explorerUrl} target="_blank" rel="noreferrer" className="mono">
                            Stellar Expert <ExternalLink size={11} />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
