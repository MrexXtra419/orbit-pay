import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ExternalLink,
  Play,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';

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

interface RunResult {
  status: string;
  code?: string;
  reason?: string;
  balanceXlm?: string;
  policy?: AgentPolicy;
  receipt?: MppReceipt;
  data?: Record<string, unknown>;
  wireTrace: WireStep[];
}

function shortKey(key: string): string {
  if (!key || key.length < 12) return key || 'Initializing...';
  return `${key.slice(0, 6)}...${key.slice(-6)}`;
}

export function App() {
  const [gateway, setGateway] = useState<GatewayStatus | null>(null);
  const [agent, setAgent] = useState<AgentState | null>(null);
  const [maxPerCallInput, setMaxPerCallInput] = useState('0.50');
  const [maxBudgetInput, setMaxBudgetInput] = useState('2.00');
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const [streamChunks, setStreamChunks] = useState<Array<{ chunk: number; content: string; txHash: string; explorerUrl: string }>>([]);

  const fetchGatewayStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/status');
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
      const res = await fetch('/api/agent/provision', {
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
      const res = await fetch(`/api/agent/${agent.publicKey}/policy`, {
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
      const res = await fetch(`/api/agent/${agent.publicKey}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, payload }),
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
        const res = await fetch(`/api/agent/${agent.publicKey}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: '/api/ai/stream-chunk',
            payload: { chunkIndex: i, topic: 'Stellar 2026 MPP Micropayments' },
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
                }
              : prev
          );
        }

        if (result.status === 'policy_blocked') {
          setBanner({
            kind: 'error',
            text: `Stream stopped at chunk ${i}: ${result.reason}`,
          });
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

  const budgetPct = agent
    ? Math.min(100, Math.round((agent.policy.spentXlm / Math.max(agent.policy.maxSessionBudgetXlm, 0.0001)) * 100))
    : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={20} />
          </div>
          <div>
            <h1>OrbitPay</h1>
            <p>Stellar MPP (HTTP 402) AI Agent Micropayment Gateway &amp; Spending-Cap Vault</p>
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
        </div>
      </header>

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
                <p className="muted" style={{ fontSize: '0.84rem', marginTop: 0 }}>
                  Generate a fresh Stellar Testnet keypair and fund it with 10,000 Testnet XLM via
                  Friendbot in one click. Every API call below settles a real on-chain transaction.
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
                  <span className="muted">Session Spend</span>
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
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                  <span className="muted">{budgetPct}% of delegated budget used</span>
                  <span className="muted">{agent.policy.callsCount} calls settled</span>
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Shield size={17} /> 2. Spending-Cap Policy
              </h2>
              <span className={`badge ${agent?.policy.active === false ? 'danger' : 'ok'}`}>
                {agent?.policy.active === false ? 'REVOKED' : 'ENFORCED'}
              </span>
            </div>

            <p className="muted" style={{ fontSize: '0.8rem', marginTop: 0 }}>
              Mirrors <span className="mono">contracts/agent-vault</span> rules: agents cannot sign
              payments above their per-call cap, beyond their session budget, or after kill-switch
              revocation.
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
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Paid MPP Playground, Wire Inspector & Settlement Ledger */}
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">
                <Activity size={17} /> 3. Autonomous MPP (HTTP 402) Execution
              </h2>
              <span className="badge">REAL STELLAR TESTNET TX</span>
            </div>

            <div className="action-grid">
              <div className="endpoint-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge">intent: charge</span>
                    <span className="price-tag">0.25 XLM</span>
                  </div>
                  <h3 style={{ marginTop: 8 }}>AI Market Brief</h3>
                  <p>Single-shot HTTP 402 pay-per-call intelligence request.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={() =>
                    runSingleCall(
                      '/api/ai/analyze',
                      { prompt: 'Evaluate Stellar 2026 MPP + RWA growth' },
                      'AI Market Brief'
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
                  <h3 style={{ marginTop: 8 }}>Streaming Meter</h3>
                  <p>Bills 3 inference chunks sequentially on-chain in real time.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={handleStreamInference}
                >
                  <Radio size={14} /> {busy === 'stream' ? 'Streaming...' : 'Start Stream'}
                </button>
              </div>

              <div className="endpoint-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge warn">cap test</span>
                    <span className="price-tag">0.80 XLM</span>
                  </div>
                  <h3 style={{ marginTop: 8 }}>Deep Security Audit</h3>
                  <p>Exceeds default 0.50 XLM cap — proves policy guard blocks overspend.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={!agent || busy !== null}
                  onClick={() =>
                    runSingleCall(
                      '/api/ai/deep-audit',
                      { target: 'contracts/agent-vault' },
                      'Deep Security Audit'
                    )
                  }
                >
                  <ShieldAlert size={14} /> {busy === '/api/ai/deep-audit' ? 'Checking...' : 'Test Cap Guard'}
                </button>
              </div>
            </div>

            {streamChunks.length > 0 && (
              <div className="stream-box">
                <div style={{ marginBottom: 6, color: 'var(--accent)', fontWeight: 600 }}>
                  Live Metered AI Inference Stream ({streamChunks.length}/3 chunks settled):
                </div>
                {streamChunks.map((c) => (
                  <div key={c.txHash} className="stream-line">
                    <div>{c.content}</div>
                    <div className="muted" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                      Tx:{' '}
                      <a href={c.explorerUrl} target="_blank" rel="noreferrer">
                        {shortKey(c.txHash)} <ExternalLink size={10} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {lastRun && (
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">HTTP 402 Wire-Protocol Inspector</h2>
                <span className={`badge ${lastRun.status === 'settled' ? 'ok' : 'danger'}`}>
                  {lastRun.status.toUpperCase()}
                </span>
              </div>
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
            </section>
          )}

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Verified On-Chain Settlement Ledger</h2>
              <span className="badge">{gateway?.receipts.length ?? 0} RECEIPTS</span>
            </div>

            {!gateway || gateway.receipts.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>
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
