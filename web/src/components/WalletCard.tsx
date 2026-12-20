import { Sparkles, Wallet } from 'lucide-react';
import { meterPercent } from '../meter';
import { ShortId } from './ShortId';
import { StatusBadge } from './StatusBadge';
import type { AgentState } from '../types';

interface WalletCardProps {
  agent: AgentState | null;
  busy: string | null;
  onProvision: () => void;
}

export function WalletCard({ agent, busy, onProvision }: WalletCardProps) {
  const budgetPct = agent
    ? meterPercent(agent.policy.spentXlm, agent.policy.maxSessionBudgetXlm).pct
    : 0;

  return (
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
            onClick={onProvision}
            disabled={busy !== null}
          >
            <Sparkles size={16} />
            {busy === 'provision'
              ? 'Funding via Stellar Friendbot...'
              : '1-Click Fund Testnet Agent Wallet'}
          </button>
          <p className="muted helper-line">Testnet money only: no real funds are used.</p>
        </>
      ) : (
        <div>
          <div className="kv-row">
            <span className="muted">Public Key</span>
            <ShortId kind="account" value={agent.publicKey} label="public key" />
          </div>
          <div className="kv-row balance-row">
            <span className="muted">Live Testnet Balance</span>
            <strong className="mono balance-hero">{agent.balanceXlm} XLM</strong>
          </div>
          {agent.policy.active === false && (
            <p className="frozen-line">
              <StatusBadge variant="error">
                Frozen: this agent cannot spend until it is re-enabled.
              </StatusBadge>
            </p>
          )}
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
  );
}
