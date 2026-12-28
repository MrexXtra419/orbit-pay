import { Sparkles } from 'lucide-react';
import { meterPercent } from '../meter';
import { pluralize } from '../format';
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
    <section className="card wallet-card" aria-labelledby="wallet-title">
      <div className="wallet-row">
        <div className="wallet-id">
          <h2 id="wallet-title" className="wallet-label">
            Agent wallet
          </h2>
          <span className={`wallet-state${agent ? ' wallet-state--ok' : ''}`}>
            <span className="wallet-dot" aria-hidden="true" />
            {agent ? 'Funded' : 'Not funded'}
            <span className="sr-only">{agent ? 'TESTNET LIVE' : 'NOT FUNDED'}</span>
          </span>
        </div>

        {agent ? (
          <ShortId kind="account" value={agent.publicKey} label="public key" />
        ) : (
          <button
            type="button"
            className="btn btn-primary wallet-fund"
            aria-label={
              busy === 'provision'
                ? 'Funding via Stellar Friendbot...'
                : '1-Click Fund Testnet Agent Wallet'
            }
            onClick={onProvision}
            disabled={busy !== null}
          >
            <Sparkles size={16} aria-hidden="true" />
            {busy === 'provision' ? 'Funding...' : '1-Click Fund'}
          </button>
        )}
      </div>

      {agent && agent.policy.active === false && (
        <p className="frozen-line">
          <StatusBadge variant="error">
            Frozen: this agent cannot spend until it is re-enabled.
          </StatusBadge>
        </p>
      )}

      <details className="wallet-details">
        <summary>
          {agent ? (
            <span>{`${agent.policy.callsCount} ${pluralize(agent.policy.callsCount, 'call')} settled`}</span>
          ) : (
            <span>Testnet money only: no real funds are used.</span>
          )}
          <span className="wallet-details-toggle">Details</span>
        </summary>
        {!agent ? (
          <p className="muted wallet-note">
            Provision a real Stellar Testnet keypair funded with 10,000 Testnet XLM via
            Friendbot. Every call settles a real transaction verifiable on Stellar Expert.
          </p>
        ) : (
          <div>
            <div className="kv-row balance-row">
              <span className="muted">Live Testnet Balance</span>
              <strong className="mono balance-hero">{agent.balanceXlm} XLM</strong>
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
            <div className="wallet-budget-text">
              <span className="muted">{budgetPct}% of session budget used</span>
              <span className="muted">Testnet money only: no real funds are used.</span>
            </div>
          </div>
        )}
      </details>
    </section>
  );
}
