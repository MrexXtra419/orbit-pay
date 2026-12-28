import { Activity, ExternalLink, Play, Radio, ShieldAlert } from 'lucide-react';
import type { ComponentType } from 'react';
import { shortKey } from '../format';
import { ExplorerLink } from './ExplorerLink';
import { WakingNotice } from './WakingNotice';
import type { AgentState } from '../types';

export type AuditNetwork = 'stellar:testnet' | 'stellar:pubnet';

export interface StreamChunk {
  chunk: number;
  content: string;
  txHash: string;
  explorerUrl: string;
}

export type CallStatus =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'success'; label: string; amount?: string }
  | { kind: 'blocked' }
  | { kind: 'error'; message: string };

export interface CapResult {
  reason: string;
  spentDelta: number;
}

/** The paid call the Run tab and the Home "Next up" card both use. */
export const PAID_CALL = {
  endpoint: '/api/ai/analyze',
  payload: { prompt: 'Live Stellar Mainnet throughput & XLM/USDC liquidity' },
  label: 'Live Stellar Market Brief',
} as const;

/** The over-cap call (0.80 XLM) used to test the spending cap. */
export function capTestCall(agent: AgentState | null, auditTarget: string, auditNetwork: AuditNetwork) {
  return {
    endpoint: '/api/ai/deep-audit',
    payload: { target: auditTarget || agent?.publicKey, network: auditNetwork },
    label: 'On-Chain Account Auditor',
  };
}

interface EndpointsCardProps {
  agent: AgentState | null;
  busy: string | null;
  auditTarget: string;
  auditNetwork: AuditNetwork;
  streamChunks: StreamChunk[];
  capResult?: CapResult | null;
  callStatus?: CallStatus;
  onAuditTargetChange: (value: string) => void;
  onAuditNetworkChange: (value: AuditNetwork) => void;
  onRunCall: (endpoint: string, payload: Record<string, unknown>, label: string) => void;
  onStream: () => void;
}

function CallStatusLine({ status }: { status: CallStatus }) {
  if (status.kind === 'idle') return null;
  const dot = (
    <span aria-hidden="true" className="call-status-dot">
      {'\u25cf'}{' '}
    </span>
  );
  if (status.kind === 'running') return <>{dot}Running: waiting for the API...</>;
  if (status.kind === 'blocked') {
    return <>{dot}Blocked: this call stopped at the spending cap. The reason is in the note under the third button.</>;
  }
  if (status.kind === 'error') return <>{dot}Failed: {status.message}</>;
  if (status.amount === undefined) return <>{dot}Done: {status.label} finished.</>;
  return (
    <>
      {dot}Done: {status.label} settled <strong>{status.amount}</strong> XLM.
    </>
  );
}

export function EndpointsCard({
  agent,
  busy,
  auditTarget,
  auditNetwork,
  streamChunks,
  capResult = null,
  callStatus = { kind: 'idle' },
  onAuditTargetChange,
  onAuditNetworkChange,
  onRunCall,
  onStream,
}: EndpointsCardProps) {
  const cap = agent?.policy.maxPerCallXlm;
  const capCall = capTestCall(agent, auditTarget, auditNetwork);

  interface RowDef {
    key: string;
    name: string;
    description: string;
    intent: string;
    priceText: string;
    priceXlm: number;
    Icon: ComponentType<{ size?: number }>;
    runLabel: string;
    busyLabel: string;
    busyKey: string;
    variant: 'primary' | 'warn';
    onRun: () => void;
  }

  const rows: RowDef[] = [
    {
      key: 'brief',
      name: PAID_CALL.label,
      description:
        'Pulls live Mainnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX orderbook spread.',
      intent: 'intent: charge',
      priceText: '0.25 XLM',
      priceXlm: PRICES.brief,
      Icon: Play,
      runLabel: 'Run Paid Call',
      busyLabel: 'Settling...',
      busyKey: PAID_CALL.endpoint,
      variant: 'primary',
      onRun: () => onRunCall(PAID_CALL.endpoint, { ...PAID_CALL.payload }, PAID_CALL.label),
    },
    {
      key: 'stream',
      name: 'Live Telemetry Stream',
      description:
        'Meters 3 sequential real-time Stellar data chunks—each settled with its own on-chain Testnet tx.',
      intent: 'intent: session',
      priceText: '3 × 0.10 XLM',
      priceXlm: PRICES.stream,
      Icon: Radio,
      runLabel: 'Start Live Stream',
      busyLabel: 'Streaming...',
      busyKey: 'stream',
      variant: 'primary',
      onRun: onStream,
    },
    {
      key: 'cap',
      name: capCall.label,
      description: 'Audits any Stellar G... address (signers, thresholds, flags). Exceeds 0.50 XLM default cap!',
      intent: 'cap test / auditor',
      priceText: '0.80 XLM',
      priceXlm: PRICES.cap,
      Icon: ShieldAlert,
      runLabel: 'Run Audit / Test Cap',
      busyLabel: 'Auditing...',
      busyKey: '/api/ai/deep-audit',
      variant: 'warn',
      onRun: () => onRunCall(capCall.endpoint, capCall.payload, capCall.label),
    },
  ];

  return (
    <section className="card run-card">
      <div className="card-header">
        <h2 className="card-title">
          <Activity size={17} /> Metered Stellar APIs
        </h2>
        <span className="badge">ZERO MOCK DATA</span>
      </div>
      <p className="card-sub">(Testnet Payments; Mainnet &amp; Testnet Data)</p>

      <div className="call-rows" data-testid="call-rows">
        {rows.map((r) => {
          const over = cap !== undefined && r.priceXlm > cap;
          const isBusy = busy === r.busyKey;
          const accessibleName = isBusy ? r.busyLabel : r.runLabel;
          return (
            <div key={r.key} className="call-row">
              <span className={`call-icon call-icon--${r.variant}`} aria-hidden="true">
                <r.Icon size={18} />
              </span>
              <div className="call-main">
                <h3 className="call-name">{r.name}</h3>
                <p className="call-meta">
                  <span className="price-tag">{r.priceText}</span>
                  <span className="call-intent">{r.intent}</span>
                  {over && <span className="over-chip">Over the cap</span>}
                </p>
                <p className="call-desc" title={r.description}>
                  {r.description}
                </p>
              </div>
              <button
                type="button"
                className={`run-btn run-btn--${r.variant}`}
                aria-label={accessibleName}
                title={accessibleName}
                disabled={!agent || busy !== null}
                aria-busy={isBusy ? 'true' : undefined}
                onClick={r.onRun}
              >
                <r.Icon size={18} />
              </button>
            </div>
          );
        })}
      </div>

      <div
        role="status"
        aria-live="polite"
        data-testid="call-status"
        className={`call-status${callStatus.kind === 'error' ? ' call-status--error' : ''}`}
      >
        <CallStatusLine status={callStatus} />
      </div>
      <WakingNotice running={callStatus.kind === 'running'} />

      <div className="audit-options">
        <h3 className="audit-options-title">Account check options</h3>
        <div className="field">
          <label className="field-label" htmlFor="check-address">
            Account address
          </label>
          <input
            id="check-address"
            aria-label="Stellar address to audit"
            placeholder="Paste G... address (defaults to agent)"
            value={auditTarget}
            onChange={(e) => onAuditTargetChange(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="check-network">
            Network
          </label>
          <select
            id="check-network"
            aria-label="Target network"
            value={auditNetwork}
            onChange={(e) =>
              onAuditNetworkChange(e.target.value as 'stellar:testnet' | 'stellar:pubnet')
            }
          >
            <option value="stellar:testnet">Audit on Testnet</option>
            <option value="stellar:pubnet">Audit on Mainnet</option>
          </select>
        </div>
        <div role="status" aria-live="polite" data-testid="cap-result" className="cap-result">
          {capResult &&
            `Blocked by the spending cap: ${capResult.reason}. ${capResult.spentDelta.toFixed(2)} XLM spent by this call.`}
        </div>
      </div>

      {streamChunks.length > 0 && (
        <details className="stream-box">
          <summary>
            {streamChunks.length >= 3
              ? `Stream: ${streamChunks.length} of 3 chunks settled`
              : `Stream: chunk ${streamChunks.length} of 3 settled`}
          </summary>
          <div className="stream-list">
            <div style={{ marginBottom: 6, color: 'var(--accent)', fontWeight: 600 }}>
              Live Metered Stellar Telemetry Stream ({streamChunks.length}/3 chunks settled):
            </div>
            {streamChunks.map((c) => (
              <div key={c.txHash} className="stream-line">
                <div>{c.content}</div>
                <div className="muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                  Verified Tx:{' '}
                  <ExplorerLink kind="tx" value={c.txHash}>
                    {shortKey(c.txHash)} <ExternalLink size={10} />
                  </ExplorerLink>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

/** Real per-call prices (XLM) of the three paid calls; the Caps ruler reads these. */
export const PRICES = { brief: 0.25, stream: 0.1, cap: 0.8 } as const;
