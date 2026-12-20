import { RefreshCw, Shield, ShieldAlert, ShieldOff } from 'lucide-react';
import { meterPercent } from '../meter';
import { PRICES } from './EndpointsCard';
import { StatusBadge } from './StatusBadge';
import type { AgentState } from '../types';

export { meterPercent };

interface PolicyCardProps {
  agent: AgentState | null;
  busy: string | null;
  maxPerCallInput: string;
  maxBudgetInput: string;
  onMaxPerCallChange: (value: string) => void;
  onMaxBudgetChange: (value: string) => void;
  onUpdatePolicy: (overrides?: { active?: boolean; resetSpent?: boolean }) => void;
  onReplay: () => void;
  replayResult?: { httpStatus: number; message: string } | null;
}

export function PolicyCard({
  agent,
  busy,
  maxPerCallInput,
  maxBudgetInput,
  onMaxPerCallChange,
  onMaxBudgetChange,
  onUpdatePolicy,
  onReplay,
  replayResult = null,
}: PolicyCardProps) {
  const spent = agent?.policy.spentXlm ?? 0;
  const budget = agent?.policy.maxSessionBudgetXlm ?? 0;
  const { pct, over } = meterPercent(spent, budget);
  const capNum = Number.parseFloat(maxPerCallInput);
  const cap = Number.isFinite(capNum) && capNum > 0 ? capNum : 0;
  const scaleMax = Math.max(cap, PRICES.cap) * 1.15;
  const allowedPct = Math.min(100, (cap / scaleMax) * 100);
  const ticks = [PRICES.stream, PRICES.brief, PRICES.cap].map((price) => ({
    price,
    text: price.toFixed(2),
    side: price <= cap ? 'allowed' : 'blocked',
    left: (price / scaleMax) * 100,
  }));
  const rulerLabel = `Per-call cap ${cap.toFixed(2)} XLM: calls up to ${cap.toFixed(2)} XLM are allowed, calls above are blocked. Prices: ${ticks
    .map((t) => `${t.text} ${t.side}`)
    .join(', ')}.`;
  const usedText = `${spent.toFixed(2)} of ${budget.toFixed(2)} XLM used`;

  return (
    <div className="policy-stack">
      <section className="card caps-card">
        <div className="card-header">
          <h2 className="card-title">
            <Shield size={17} /> Spending caps
          </h2>
          <span className={`badge ${agent?.policy.active === false ? 'danger' : 'ok'}`}>
            {agent?.policy.active === false ? 'REVOKED' : 'ENFORCED'}
          </span>
        </div>

        <div role="status" aria-live="polite" data-testid="policy-status" className="policy-status">
          {!agent ? (
            <span className="status-badge status-badge--info">
              <span className="status-dot" aria-hidden="true" />
              No agent yet: fund the wallet to set caps.
            </span>
          ) : agent.policy.active === false ? (
            <StatusBadge variant="error">Revoked: all spending by this agent is blocked.</StatusBadge>
          ) : (
            <StatusBadge variant="ok">Enforced: calls over the caps are blocked.</StatusBadge>
          )}
        </div>

        <div className="price-ruler" role="img" aria-label={rulerLabel}>
          <div className="ruler-bar">
            <div className="ruler-allowed" style={{ width: `${allowedPct}%` }} />
            <div className="ruler-blocked" style={{ left: `${allowedPct}%` }} />
            {ticks.map((t) => (
              <span
                key={t.text}
                className="ruler-tick"
                data-price={t.text}
                data-side={t.side}
                style={{ left: `${t.left}%` }}
              >
                <span className="ruler-tick-label mono">{t.text}</span>
              </span>
            ))}
          </div>
          <div className="ruler-legend">
            <span className="ruler-legend-allowed">Allowed</span>
            <span className="ruler-legend-blocked">Blocked</span>
          </div>
        </div>

        <div className="field-grid">
          <div className="field">
            <label htmlFor="per-call-cap">Max Per Call (XLM)</label>
            <input
              id="per-call-cap"
              type="number"
              step="0.05"
              min="0.05"
              value={maxPerCallInput}
              onChange={(e) => onMaxPerCallChange(e.target.value)}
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
              onChange={(e) => onMaxBudgetChange(e.target.value)}
            />
          </div>
        </div>

        <div className="caps-actions">
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            disabled={!agent || busy !== null}
            onClick={() => onUpdatePolicy()}
          >
            Update Caps
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!agent || busy !== null}
            onClick={() => onUpdatePolicy({ resetSpent: true })}
            title="Reset cumulative session spend counter"
          >
            <RefreshCw size={14} /> Reset
          </button>
        </div>

        {agent && (
          <div className="usage-meter">
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Session spend against budget"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-valuetext={usedText}
            >
              <div
                className={`progress-fill ${pct >= 80 ? 'near-limit' : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="usage-meter-text">
              <span className="muted">
                {usedText} ({pct}%)
              </span>
              {over && <strong className="over-budget">Over budget</strong>}
            </div>
          </div>
        )}
      </section>

      <section className="card safety-card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldAlert size={17} /> Safety
          </h2>
        </div>
        {agent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-full"
              disabled={!agent.canTestReplay || busy !== null}
              onClick={onReplay}
              title="Replays your last settled Authorization header to prove HTTP 409 double-spend rejection"
            >
              <ShieldAlert size={15} />
              {busy === 'replay' ? 'Testing Replay...' : 'Test Replay Attack Defense (409)'}
            </button>
            {replayResult && (
              <div
                role="status"
                aria-live="polite"
                className="replay-result"
                title={`${replayResult.httpStatus}: ${replayResult.message}`}
              >
                <StatusBadge variant="409">
                  {replayResult.httpStatus === 409 ? '409 Conflict' : `HTTP ${replayResult.httpStatus}`}
                </StatusBadge>
                <span className="muted replay-text">{replayResult.message}</span>
              </div>
            )}

            <button
              type="button"
              className={`btn btn-full ${agent.policy.active ? 'btn-danger-outline' : 'btn-primary'}`}
              disabled={busy !== null}
              onClick={() => onUpdatePolicy({ active: !agent.policy.active })}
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
          </div>
        ) : (
          <p className="muted helper-line">Fund the wallet to unlock the safety controls.</p>
        )}

        <details className="more-details">
          <summary>Details</summary>
          {agent && (
            <p className="muted helper-line">
              Stops this agent from spending at once. Re-enabling lets it spend again within the caps.
            </p>
          )}
          <p className="muted policy-mirror">
            Mirrors <span className="mono">contracts/agent-vault/src/lib.rs</span>: blocks
            overspending before XDR signing and supports instant owner revocation.
          </p>
        </details>
      </section>
    </div>
  );
}
