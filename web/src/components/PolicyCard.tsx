import { RefreshCw, Shield, ShieldAlert, ShieldOff } from 'lucide-react';
import type { AgentState } from '../types';

interface PolicyCardProps {
  agent: AgentState | null;
  busy: string | null;
  maxPerCallInput: string;
  maxBudgetInput: string;
  onMaxPerCallChange: (value: string) => void;
  onMaxBudgetChange: (value: string) => void;
  onUpdatePolicy: (overrides?: { active?: boolean; resetSpent?: boolean }) => void;
  onReplay: () => void;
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
}: PolicyCardProps) {
  return (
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

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-full ${agent.policy.active ? 'btn-danger' : 'btn-primary'}`}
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
        </div>
      )}
    </section>
  );
}
