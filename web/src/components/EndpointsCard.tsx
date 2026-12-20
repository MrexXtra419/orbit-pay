import { Activity, ExternalLink, Play, Radio, ShieldAlert } from 'lucide-react';
import { shortKey } from '../format';
import { ExplorerLink } from './ExplorerLink';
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
  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">
          <Activity size={17} /> 3. Metered Stellar APIs (Testnet Payments; Mainnet &amp; Testnet Data)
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
            aria-busy={busy === '/api/ai/analyze' ? 'true' : undefined}
            onClick={() =>
              onRunCall(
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
            aria-busy={busy === 'stream' ? 'true' : undefined}
            onClick={onStream}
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
                onChange={(e) => onAuditTargetChange(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginTop: 6 }}>
              <select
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
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            disabled={!agent || busy !== null}
            aria-busy={busy === '/api/ai/deep-audit' ? 'true' : undefined}
            onClick={() =>
              onRunCall(
                '/api/ai/deep-audit',
                { target: auditTarget || agent?.publicKey, network: auditNetwork },
                'On-Chain Account Auditor'
              )
            }
          >
            <ShieldAlert size={14} />{' '}
            {busy === '/api/ai/deep-audit' ? 'Auditing...' : 'Run Audit / Test Cap'}
          </button>
          <div role="status" aria-live="polite" data-testid="cap-result" className="cap-result">
            {capResult &&
              `Blocked by the spending cap: ${capResult.reason}. ${capResult.spentDelta.toFixed(2)} XLM spent by this call.`}
          </div>
        </div>
      </div>

      <div role="status" aria-live="polite" data-testid="call-status" className="call-status">
        <CallStatusLine status={callStatus} />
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
                <ExplorerLink kind="tx" value={c.txHash}>
                  {shortKey(c.txHash)} <ExternalLink size={10} />
                </ExplorerLink>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
