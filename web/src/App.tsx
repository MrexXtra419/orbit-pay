import { useCallback, useEffect, useState } from 'react';
import { Activity, ExternalLink, Lock, Shield, ShieldCheck, Zap } from 'lucide-react';
import { requestJson } from './api';
import { PRODUCT_NAME } from './brand';
import { config } from './config';
import { plainError } from './errors';
import { shortKey } from './format';
import { ExplorerLink } from './components/ExplorerLink';
import { EndpointsCard } from './components/EndpointsCard';
import type { AuditNetwork, CallStatus, CapResult, StreamChunk } from './components/EndpointsCard';
import { Inspector } from './components/Inspector';
import type { InspectorTab } from './components/Inspector';
import { Ledger } from './components/Ledger';
import { TryItSteps } from './components/TryItSteps';
import { PolicyCard } from './components/PolicyCard';
import { WalletCard } from './components/WalletCard';
import { StatusBadge } from './components/StatusBadge';
import type { AgentState, GatewayStatus, RunResult } from './types';


export function App() {
  const [gateway, setGateway] = useState<GatewayStatus | null>(null);
  const vaultContractId = config.vaultContractId || gateway?.vaultContractId || '';
  const [agent, setAgent] = useState<AgentState | null>(null);
  const [maxPerCallInput, setMaxPerCallInput] = useState('0.50');
  const [maxBudgetInput, setMaxBudgetInput] = useState('2.00');
  const [auditTarget, setAuditTarget] = useState('');
  const [auditNetwork, setAuditNetwork] = useState<AuditNetwork>('stellar:testnet');
  const [activeTab, setActiveTab] = useState<InspectorTab>('data');
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const [streamChunks, setStreamChunks] = useState<StreamChunk[]>([]);

  // UI-only progress flags for the Try it strip (this session).
  const [paidCallDone, setPaidCallDone] = useState(false);
  const [capTested, setCapTested] = useState(false);

  const [capResult, setCapResult] = useState<CapResult | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>({ kind: 'idle' });

  const [pollFailures, setPollFailures] = useState(0);

  const fetchGatewayStatus = useCallback(async () => {
    try {
      const { res, data } = await requestJson<GatewayStatus>('/api/status');
      if (!res.ok) throw new Error(`Status poll failed (HTTP ${res.status})`);
      setGateway(data);
      setPollFailures(0);
    } catch {
      // Keep the last known gateway data; surface the failure via the offline notice.
      setPollFailures((n) => n + 1);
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
      const { res, data } = await requestJson<any>('/api/agent/provision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: 'Orbit Autonomous AI Agent',
          maxPerCallXlm: Number.parseFloat(maxPerCallInput) || 0.5,
          maxSessionBudgetXlm: Number.parseFloat(maxBudgetInput) || 2.0,
        }),
      });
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
      const { res, data } = await requestJson<any>(`/api/agent/${agent.publicKey}/policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          maxPerCallXlm: Number.parseFloat(maxPerCallInput),
          maxSessionBudgetXlm: Number.parseFloat(maxBudgetInput),
          ...overrides,
        }),
      });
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
      setBanner({ kind: 'error', text: plainError(err instanceof Error ? err.message : String(err)) });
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
    setCallStatus({ kind: 'running' });
    try {
      const { res, data: result } = await requestJson<RunResult>(`/api/agent/${agent.publicKey}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, payload }),
      });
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
        setCapTested(true);
        setCapResult({
          reason: String(result.reason ?? ''),
          spentDelta: (result.policy?.spentXlm ?? agent.policy.spentXlm) - agent.policy.spentXlm,
        });
        setCallStatus({ kind: 'blocked' });
        setBanner({
          kind: 'error',
          text: `Policy Guard Blocked ${label}: ${result.reason}`,
        });
      } else if (res.ok && result.receipt) {
        setCapResult(null);
        setPaidCallDone(true);
        setCallStatus({ kind: 'success', label, amount: result.receipt.amount });
        setBanner({
          kind: 'success',
          text: `${label} settled ${result.receipt.amount} XLM on Stellar Testnet (Ledger #${result.receipt.ledger ?? 'live'}).`,
        });
      } else {
        const failure = plainError((result as { error?: string }).error || 'Call failed');
        setCallStatus({ kind: 'error', message: failure });
        setBanner({ kind: 'error', text: failure });
      }
      await fetchGatewayStatus();
    } catch (err) {
      const failure = plainError(err instanceof Error ? err.message : String(err));
      setCallStatus({ kind: 'error', message: failure });
      setBanner({ kind: 'error', text: failure });
    } finally {
      setBusy(null);
    }
  }

  async function handleReplayAttackTest() {
    if (!agent) return;
    setBusy('replay');
    setBanner(null);
    setCallStatus({ kind: 'running' });
    try {
      const { res, data } = await requestJson<any>(`/api/agent/${agent.publicKey}/replay-test`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error(data.error || 'Replay test failed');
      setLastRun({
        status: data.status,
        wireTrace: data.wireTrace,
      });
      setActiveTab('wire');
      setCallStatus({ kind: 'success', label: 'Duplicate-payment check' });
      setBanner({
        kind: 'success',
        text: `Replay Attack Defeated (HTTP ${data.httpStatus}): ${data.body?.message || 'Duplicate settlement blocked.'}`,
      });
    } catch (err) {
      const failure = plainError(err instanceof Error ? err.message : String(err));
      setCallStatus({ kind: 'error', message: failure });
      setBanner({ kind: 'error', text: failure });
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
    setCallStatus({ kind: 'running' });
    let streamTotal = 0;
    let streamDone = true;
    setStreamChunks([]);

    try {
      for (let i = 1; i <= 3; i += 1) {
        const { res, data: result } = await requestJson<RunResult>(`/api/agent/${agent.publicKey}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: '/api/ai/stream-chunk',
            payload: { chunkIndex: i },
          }),
        });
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
          setCapTested(true);
          setActiveTab('wire');
          streamDone = false;
          setCallStatus({ kind: 'blocked' });
          setBanner({ kind: 'error', text: `Stream stopped at chunk ${i}: ${result.reason}` });
          break;
        }

        if (!res.ok || !result.receipt) {
          throw new Error((result as { error?: string }).error || `Stream chunk ${i} failed`);
        }

        streamTotal += Number.parseFloat(result.receipt.amount) || 0;
        setCapResult(null);
        setPaidCallDone(true);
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
      if (streamDone) {
        setCallStatus({ kind: 'success', label: 'Live Telemetry Stream', amount: streamTotal.toFixed(2) });
      }
    } catch (err) {
      const failure = plainError(err instanceof Error ? err.message : String(err));
      setCallStatus({ kind: 'error', message: failure });
      setBanner({ kind: 'error', text: failure });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={21} />
          </div>
          <div>
            <h1>
              {PRODUCT_NAME} <span className="badge">MPP / HTTP 402</span>
            </h1>
            <p>Autonomous AI Agent Micropayment Gateway &amp; Soroban Spending-Cap Vault on Stellar</p>
            <p className="explainer">
              {PRODUCT_NAME} lets an AI agent pay for API calls with tiny Stellar Testnet payments,
              under a spending cap. Built for judges and developers: follow the 4 steps below.
            </p>
          </div>
        </div>

        <div className="status-pills">
          <StatusBadge variant="warn">Testnet: no real money</StatusBadge>
          <span className="pill">
            <span className="dot" />
            Network: <strong>stellar:testnet</strong>
          </span>
          <span className="pill">
            Merchant:{' '}
            {gateway?.merchantPublicKey ? (
              <ExplorerLink kind="account" value={gateway.merchantPublicKey} className="mono">
                {shortKey(gateway.merchantPublicKey)} <ExternalLink size={11} />
              </ExplorerLink>
            ) : pollFailures > 0 ? (
              <strong className="pill-offline">Offline</strong>
            ) : (
              <strong>Booting... (the API may take up to a minute to wake up)</strong>
            )}
          </span>
          <span className="pill">
            Settled: <strong>{gateway?.stats.totalSettledXlm ?? '0.0000'} XLM</strong> (
            {gateway?.stats.totalCallsSettled ?? 0} calls)
          </span>
          {vaultContractId && (
            <span className="pill">
              Soroban Vault:{' '}
              <ExplorerLink kind="contract" value={vaultContractId} className="mono">
                {shortKey(vaultContractId)} <ExternalLink size={11} />
              </ExplorerLink>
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

      {pollFailures > 0 && (
        <div className="banner offline" role="status">
          API server offline — retrying… (it may be waking up; this can take up to a minute)
        </div>
      )}

      <div role="status" aria-live="polite">
        {banner?.kind === 'success' && <div className="banner success">{banner.text}</div>}
      </div>
      <div role="alert">
        {banner?.kind === 'error' && <div className="banner error">{banner.text}</div>}
      </div>

      <TryItSteps fundDone={agent !== null} paidCallDone={paidCallDone} capTested={capTested} />

      <div className="grid-main">
        <div className="stack">
          <WalletCard agent={agent} busy={busy} onProvision={handleProvisionAgent} />
          <PolicyCard
            agent={agent}
            busy={busy}
            maxPerCallInput={maxPerCallInput}
            maxBudgetInput={maxBudgetInput}
            onMaxPerCallChange={setMaxPerCallInput}
            onMaxBudgetChange={setMaxBudgetInput}
            onUpdatePolicy={handleUpdatePolicy}
            onReplay={handleReplayAttackTest}
          />
        </div>

        <div className="stack">
          <EndpointsCard
            agent={agent}
            busy={busy}
            auditTarget={auditTarget}
            auditNetwork={auditNetwork}
            streamChunks={streamChunks}
            capResult={capResult}
            callStatus={callStatus}
            onAuditTargetChange={setAuditTarget}
            onAuditNetworkChange={setAuditNetwork}
            onRunCall={runSingleCall}
            onStream={handleStreamInference}
          />
          <Inspector lastRun={lastRun} activeTab={activeTab} onTabChange={setActiveTab} />
          <Ledger gateway={gateway} />
        </div>
      </div>
    </div>
  );
}
