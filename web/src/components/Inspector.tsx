import { useState } from 'react';
import { Activity, Check, Code2, Copy, Terminal } from 'lucide-react';
import type { RunResult } from '../types';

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

interface InspectorProps {
  lastRun: RunResult | null;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
}

export function Inspector({ lastRun, activeTab, onTabChange }: InspectorProps) {
  const [copiedSdk, setCopiedSdk] = useState(false);

  function handleCopySdk() {
    navigator.clipboard?.writeText(SDK_SNIPPET);
    setCopiedSdk(true);
    setTimeout(() => setCopiedSdk(false), 1800);
  }

  return (
    <section className="card">
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'data'}
          className={`tab-btn ${activeTab === 'data' ? 'active' : ''}`}
          onClick={() => onTabChange('data')}
        >
          <Activity size={14} /> Live API Output
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'wire'}
          className={`tab-btn ${activeTab === 'wire' ? 'active' : ''}`}
          onClick={() => onTabChange('wire')}
        >
          <Terminal size={14} /> HTTP 402 Wire Trace
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sdk'}
          className={`tab-btn ${activeTab === 'sdk' ? 'active' : ''}`}
          onClick={() => onTabChange('sdk')}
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
  );
}
