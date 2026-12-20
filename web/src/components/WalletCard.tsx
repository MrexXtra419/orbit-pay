import { ExternalLink, Sparkles, Wallet } from 'lucide-react';
import { shortKey } from '../format';
import { ExplorerLink } from './ExplorerLink';
import type { AgentState } from '../types';

interface WalletCardProps {
  agent: AgentState | null;
  busy: string | null;
  onProvision: () => void;
}

export function WalletCard({ agent, busy, onProvision }: WalletCardProps) {
  const budgetPct = agent
    ? Math.min(
        100,
        Math.round((agent.policy.spentXlm / Math.max(agent.policy.maxSessionBudgetXlm, 0.0001)) * 100)
      )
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
        </>
      ) : (
        <div>
          <div className="kv-row">
            <span className="muted">Public Key</span>
            <ExplorerLink kind="account" value={agent.publicKey} className="mono">
              {shortKey(agent.publicKey)} <ExternalLink size={11} />
            </ExplorerLink>
          </div>
          <div className="kv-row">
            <span className="muted">Live Testnet Balance</span>
            <strong className="mono">{agent.balanceXlm} XLM</strong>
          </div>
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
