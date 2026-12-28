import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Activity, Code2, ExternalLink, Lock, Shield, ShieldCheck, X, Zap } from 'lucide-react';
import { requestJson } from './api';
import { PRODUCT_NAME } from './brand';
import { config } from './config';
import { NEED_AGENT_MESSAGE, plainError } from './errors';
import { pluralize, shortKey } from './format';
import { ExplorerLink } from './components/ExplorerLink';
import { EndpointsCard, PAID_CALL, capTestCall } from './components/EndpointsCard';
import type { AuditNetwork, CallStatus, CapResult, StreamChunk } from './components/EndpointsCard';
import { Inspector } from './components/Inspector';
import type { InspectorTab } from './components/Inspector';
import { ResultSheet } from './components/ResultSheet';
import type { SheetInfo } from './components/ResultSheet';
import { Ledger } from './components/Ledger';
import { NextUpCard } from './components/NextUpCard';
import { LatestReceipt } from './components/LatestReceipt';
import { PolicyCard, SafetyCard, SpendingCapsCard } from './components/PolicyCard';
import { WalletCard } from './components/WalletCard';
import { StatusBadge } from './components/StatusBadge';
import { AppHeader } from './components/AppHeader';
import { BottomMenu } from './components/BottomMenu';
import type { Tab } from './components/BottomMenu';
import { useIsDesktop } from './useIsDesktop';
import type { AgentState, GatewayStatus, RunResult, WireStep } from './types';

type ColView = 'activity' | 'developer';
const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]';


export function App() {
  const [gateway, setGateway] = useState<GatewayStatus | null>(null);
  const vaultContractId = config.vaultContractId || gateway?.vaultContractId || '';
  const [agent, setAgent] = useState<AgentState | null>(null);
  const [maxPerCallInput, setMaxPerCallInput] = useState('0.50');
  const [maxBudgetInput, setMaxBudgetInput] = useState('2.00');
  const [auditTarget, setAuditTarget] = useState('');
  const [auditNetwork, setAuditNetwork] = useState<AuditNetwork>('stellar:testnet');
  const [activeTab, setActiveTab] = useState<InspectorTab>('data');
  const [tab, setTab] = useState<Tab>('home');
  const isDesktop = useIsDesktop();
  // Desktop only: which card column 3 shows. Lives here so a resize keeps it.
  const [colView, setColView] = useState<ColView>('activity');
  const runRef = useRef<HTMLDivElement>(null);
  const capsRef = useRef<HTMLDivElement>(null);
  const activityTabRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [replayResult, setReplayResult] = useState<{ httpStatus: number; message: string } | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  // The banner the person closed. Every new message is a new object, so it shows again.
  const [dismissedBanner, setDismissedBanner] = useState<typeof banner>(null);
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const [streamChunks, setStreamChunks] = useState<StreamChunk[]>([]);
  // Developer tab: the trace a newer run replaced, and the raw text of the last failed call.
  const [previousTrace, setPreviousTrace] = useState<WireStep[] | null>(null);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const lastRunRef = useRef<RunResult | null>(null);
  // Result sheet (after a settled call) and the control to give focus back to.
  const [sheet, setSheet] = useState<SheetInfo | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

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

  // Success banners clear themselves; error banners stay until the next action.
  useEffect(() => {
    if (banner?.kind !== 'success') return;
    const t = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    fetchGatewayStatus();
    const timer = setInterval(fetchGatewayStatus, 8000);
    return () => clearInterval(timer);
  }, [fetchGatewayStatus]);

  function recordRun(result: RunResult) {
    const before = lastRunRef.current;
    if (before?.wireTrace?.length && result.wireTrace?.length) setPreviousTrace(before.wireTrace);
    lastRunRef.current = result;
    setLastRun(result);
  }

  // The Developer tab keeps raw server text only where plain English replaced it;
  // an unchanged message is already visible in the banner.
  function noteServerMessage(raw: string) {
    setServerMessage(plainError(raw) !== raw ? raw : null);
  }

  function rememberOpener() {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  async function handleProvisionAgent() {
    setBusy('provision');
    setBanner(null);
    setServerMessage(null);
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
      const raw = err instanceof Error ? err.message : String(err);
      noteServerMessage(raw);
      setBanner({ kind: 'error', text: plainError(raw) });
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
      setBanner({ kind: 'error', text: NEED_AGENT_MESSAGE });
      return;
    }
    rememberOpener();
    setBusy(endpoint);
    setBanner(null);
    setCallStatus({ kind: 'running' });
    try {
      const { res, data: result } = await requestJson<RunResult>(`/api/agent/${agent.publicKey}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, payload }),
      });
      recordRun(result);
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
        setSheet({
          title: `${label} settled`,
          amount: result.receipt.amount,
          ledger: result.receipt.ledger ?? 'live',
          txHash: result.receipt.txHash,
        });
      } else {
        const failure = plainError((result as { error?: string }).error || 'Call failed');
        noteServerMessage(String((result as { error?: string }).error || 'Call failed'));
        setCallStatus({ kind: 'error', message: failure });
        setBanner({ kind: 'error', text: failure });
      }
      await fetchGatewayStatus();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      noteServerMessage(raw);
      const failure = plainError(raw);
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
      recordRun({
        status: data.status,
        wireTrace: data.wireTrace,
      });
      setActiveTab('wire');
      setCallStatus({ kind: 'success', label: 'Duplicate-payment check' });
      setReplayResult({
        httpStatus: Number(data.httpStatus) || 409,
        message: data.body?.message || 'Duplicate settlement blocked.',
      });
      setBanner({
        kind: 'success',
        text: `Replay Attack Defeated (HTTP ${data.httpStatus}): ${data.body?.message || 'Duplicate settlement blocked.'}`,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      noteServerMessage(raw);
      const failure = plainError(raw);
      setCallStatus({ kind: 'error', message: failure });
      setBanner({ kind: 'error', text: failure });
    } finally {
      setBusy(null);
    }
  }

  async function handleStreamInference() {
    if (!agent) {
      setBanner({ kind: 'error', text: NEED_AGENT_MESSAGE });
      return;
    }
    rememberOpener();
    setBusy('stream');
    setBanner(null);
    setCallStatus({ kind: 'running' });
    let streamTotal = 0;
    let lastReceipt: RunResult['receipt'];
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
        recordRun(result);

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
        lastReceipt = result.receipt;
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
        if (lastReceipt) {
          setSheet({
            title: 'Live Telemetry Stream settled',
            amount: streamTotal.toFixed(2),
            ledger: lastReceipt.ledger ?? 'live',
            txHash: lastReceipt.txHash,
          });
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      noteServerMessage(raw);
      const failure = plainError(raw);
      setCallStatus({ kind: 'error', message: failure });
      setBanner({ kind: 'error', text: failure });
    } finally {
      setBusy(null);
    }
  }

  const latestReceipt = gateway?.receipts[0] ?? null;
  const booting = !gateway?.merchantPublicKey && pollFailures === 0;
  const bootingText = <strong>Booting... (the API may take up to a minute to wake up)</strong>;
  const about = (
    <details className="about-details">
      <summary>About this demo</summary>
      <section className="about-group" aria-label="About this demo">
      <div className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={21} />
          </div>
          <div>
            <p className="brand-name">
              {PRODUCT_NAME} <span className="badge">MPP / HTTP 402</span>
            </p>
            <p>Autonomous AI Agent Micropayment Gateway &amp; Soroban Spending-Cap Vault on Stellar</p>
            <p className="explainer">
              {PRODUCT_NAME} lets an AI agent pay for API calls with tiny Stellar Testnet payments,
              under a spending cap. Built for judges and developers: follow the steps in Next up.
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
            ) : tab === 'home' || isDesktop ? (
              bootingText
            ) : (
              <strong>…</strong>
            )}
          </span>
          <span className="pill">
            Settled: <strong>{gateway?.stats.totalSettledXlm ?? '0.0000'} XLM</strong> (
            {`${gateway?.stats.totalCallsSettled ?? 0} ${pluralize(gateway?.stats.totalCallsSettled ?? 0, 'call')})`}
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
      </div>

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
      </section>
    </details>
  );
  const panel = (id: Tab, label: string, children: ReactNode) => (
    <section className="tab-panel" data-tab={id} aria-label={label} hidden={tab !== id}>
      {children}
    </section>
  );

  function focusFirst(el: HTMLElement | null) {
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    el.querySelector<HTMLElement>(FIRST_CONTROL)?.focus();
  }

  // Phone: switch tab. Desktop: everything is on screen, so move to the section instead.
  function goTab(target: 'run' | 'caps' | 'activity') {
    if (!isDesktop) {
      setTab(target);
      return;
    }
    if (target === 'activity') {
      setColView('activity');
      activityTabRef.current?.focus();
    } else {
      focusFirst(target === 'run' ? runRef.current : capsRef.current);
    }
  }

  const walletCard = <WalletCard agent={agent} busy={busy} onProvision={handleProvisionAgent} />;
  const nextUpCard = (
    <NextUpCard
      fundDone={agent !== null}
      paidCallDone={paidCallDone}
      capTested={capTested}
      busy={busy}
      callStatus={callStatus}
      capResult={capResult}
      maxPerCallXlm={agent?.policy.maxPerCallXlm ?? null}
      latestReceipt={latestReceipt}
      onFund={handleProvisionAgent}
      onPaidCall={() => runSingleCall(PAID_CALL.endpoint, { ...PAID_CALL.payload }, PAID_CALL.label)}
      onCapTest={() => {
        const c = capTestCall(agent, auditTarget, auditNetwork);
        runSingleCall(c.endpoint, c.payload, c.label);
      }}
      onGoTab={goTab}
    />
  );
  const latestReceiptRow = <LatestReceipt receipt={latestReceipt} onOpen={() => goTab('activity')} />;
  const runCard = (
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
  );
  const capsProps = {
    agent,
    busy,
    maxPerCallInput,
    maxBudgetInput,
    onMaxPerCallChange: setMaxPerCallInput,
    onMaxBudgetChange: setMaxBudgetInput,
    onUpdatePolicy: handleUpdatePolicy,
  };
  const safetyProps = { agent, busy, onUpdatePolicy: handleUpdatePolicy, onReplay: handleReplayAttackTest, replayResult };
  const inspector = (
    <Inspector
      lastRun={lastRun}
      previousTrace={previousTrace}
      serverMessage={serverMessage}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    />
  );

  const shownBanner = banner && banner !== dismissedBanner ? banner : null;
  const dismissButton = (
    <button
      type="button"
      className="banner-dismiss"
      aria-label="Dismiss message"
      onClick={() => setDismissedBanner(banner)}
    >
      <X size={18} aria-hidden="true" />
    </button>
  );

  const notices = (
    <>
      {pollFailures > 0 && (
        <div className="banner offline" role="status">
          API server offline — retrying… (it may be waking up; this can take up to a minute)
        </div>
      )}
      {booting && tab !== 'home' && !isDesktop && <div className="banner booting">{bootingText}</div>}

      <div className="banner-dock">
        <div role="status" aria-live="polite">
          {shownBanner?.kind === 'success' && (
            <div className="banner success">
              <span className="banner-text">{shownBanner.text}</span>
              {dismissButton}
            </div>
          )}
        </div>
        <div role="alert">
          {shownBanner?.kind === 'error' && (
            <div className="banner error">
              <span className="banner-text">{shownBanner.text}</span>
              {dismissButton}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const sheetEl = sheet && (
    <ResultSheet {...sheet} returnFocusTo={openerRef.current} onClose={() => setSheet(null)} />
  );

  if (isDesktop) {
    return (
      <div className="app-shell app-shell--desktop">
        <AppHeader agent={agent} />

        <main className="desk-main">
          {notices}
          <div className="desk-cols">
            <section className="desk-col" data-testid="col-1" aria-label="Wallet and run">
              {walletCard}
              <div ref={runRef}>{runCard}</div>
            </section>

            <section className="desk-col" data-testid="col-2" aria-label="Next step and caps">
              {nextUpCard}
              {latestReceiptRow}
              <div ref={capsRef}>
                <SpendingCapsCard {...capsProps} />
              </div>
              {about}
            </section>

            <section className="desk-col" data-testid="col-3" aria-label="Activity, developer and safety">
              <div className="seg seg--two" role="tablist" aria-label="Column view">
                <button
                  ref={activityTabRef}
                  type="button"
                  role="tab"
                  id="colview-tab-activity"
                  aria-controls="colview-panel"
                  aria-selected={colView === 'activity'}
                  className={`seg-btn ${colView === 'activity' ? 'active' : ''}`}
                  onClick={() => setColView('activity')}
                >
                  <Activity size={14} aria-hidden="true" /> Activity
                </button>
                <button
                  type="button"
                  role="tab"
                  id="colview-tab-developer"
                  aria-controls="colview-panel"
                  aria-selected={colView === 'developer'}
                  className={`seg-btn ${colView === 'developer' ? 'active' : ''}`}
                  onClick={() => setColView('developer')}
                >
                  <Code2 size={14} aria-hidden="true" /> Developer
                </button>
              </div>
              <div role="tabpanel" id="colview-panel" aria-labelledby={`colview-tab-${colView}`} className="colview-panel">
                {colView === 'activity' ? <Ledger gateway={gateway} /> : inspector}
              </div>
              <SafetyCard {...safetyProps} />
            </section>
          </div>
        </main>

        {sheetEl}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <AppHeader agent={agent} />

      <main className="app-scroll">
        {notices}

        {panel(
          'home',
          'Home',
          <div className="stack home-stack">
            {walletCard}
            {nextUpCard}
            {latestReceiptRow}
            {about}
          </div>
        )}

        {panel('run', 'Run', runCard)}

        {panel('activity', 'Activity', <Ledger gateway={gateway} />)}

        {panel('caps', 'Caps', <PolicyCard {...capsProps} {...safetyProps} />)}

        {panel('developer', 'Developer', inspector)}
      </main>

      <BottomMenu active={tab} onChange={setTab} />

      {sheetEl}
    </div>
  );
}
