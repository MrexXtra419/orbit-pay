import { PRODUCT_NAME } from '../brand';
import { useState, type KeyboardEvent } from 'react';
import { Activity, Check, Code2, Copy, Terminal } from 'lucide-react';
import type { RunResult, WireStep } from '../types';
import { CopyButton } from './CopyButton';
import { WireTrace } from './WireTrace';

export const SDK_SNIPPET = `import express from 'express';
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

export type InspectorTab = 'data' | 'wire' | 'sdk';

// `label` is what people see; `name` is the locked accessible name (aria-label).
const TABS: { id: InspectorTab; label: string; name: string; Icon: typeof Activity }[] = [
  { id: 'data', label: 'Response', name: 'Live API Output', Icon: Activity },
  { id: 'wire', label: 'Wire trace', name: 'HTTP 402 Wire Trace', Icon: Terminal },
  { id: 'sdk', label: 'SDK', name: '3-Line Developer SDK', Icon: Code2 },
];

interface InspectorProps {
  lastRun: RunResult | null;
  /** The trace that the latest run replaced, kept collapsed under the current one. */
  previousTrace?: WireStep[] | null;
  /** Raw text from the last failed server call; plain English lives elsewhere. */
  serverMessage?: string | null;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
}

export function Inspector({ lastRun, previousTrace = null, serverMessage = null, activeTab, onTabChange }: InspectorProps) {
  const [copiedSdk, setCopiedSdk] = useState(false);

  function handleCopySdk() {
    navigator.clipboard?.writeText(SDK_SNIPPET);
    setCopiedSdk(true);
    setTimeout(() => setCopiedSdk(false), 1800);
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, id: InspectorTab) {
    const i = TABS.findIndex((t) => t.id === id);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = TABS[next].id;
    onTabChange(target);
    document.getElementById(`inspector-tab-${target}`)?.focus();
  }

  return (
    <section className="card inspector-card">
      <div className="seg" role="tablist" aria-label="Inspector views">
        {TABS.map(({ id, label, name, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`inspector-tab-${id}`}
            aria-label={name}
            aria-controls="inspector-panel"
            aria-selected={activeTab === id}
            tabIndex={activeTab === id ? 0 : -1}
            className={`seg-btn ${activeTab === id ? 'active' : ''}`}
            onClick={() => onTabChange(id)}
            onKeyDown={(e) => handleTabKeyDown(e, id)}
          >
            <Icon size={14} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="inspector-panel"
        aria-labelledby={`inspector-tab-${activeTab}`}
      >
      {activeTab === 'data' && (
        <div>
          {lastRun?.data && (
            <div className="output-actions">
              <CopyButton value={JSON.stringify(lastRun.data, null, 2)} label="API output" />
            </div>
          )}
          {!lastRun?.data ? (
            <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>
              Open the Run tab and run a paid call to inspect live Stellar Mainnet telemetry, SDEX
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
            <WireTrace steps={lastRun.wireTrace} />
          )}
          {previousTrace && previousTrace.length > 0 && lastRun?.wireTrace?.length ? (
            <details className="prev-trace">
              <summary>Previous trace</summary>
              <WireTrace steps={previousTrace} controls={false} />
            </details>
          ) : null}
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
              Drop {PRODUCT_NAME} MPP middleware into any Express/Node.js API to monetize endpoints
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
      </div>

      {serverMessage && (
        <div className="server-message">
          <div className="server-message-top">
            <span className="server-message-title">Last server message</span>
            <CopyButton value={serverMessage} label="last server message" />
          </div>
          <pre className="mono server-message-text">{serverMessage}</pre>
        </div>
      )}
    </section>
  );
}
