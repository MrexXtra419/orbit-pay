import { ExternalLink } from 'lucide-react';
import { CopyButton } from './CopyButton';
import { ExplorerLink } from './ExplorerLink';
import { ShortId, shorten } from './ShortId';
import { pluralize } from '../format';
import type { GatewayStatus } from '../types';

interface LedgerProps {
  gateway: GatewayStatus | null;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function Ledger({ gateway }: LedgerProps) {
  const receipts = gateway?.receipts ?? [];
  return (
    <section className="card ledger-card">
      <div className="card-header">
        <h2 className="card-title">Verified On-Chain Settlement Ledger</h2>
        <span className="badge">{`${receipts.length} ${pluralize(receipts.length, 'RECEIPT', 'RECEIPTS')}`}</span>
      </div>

      {receipts.length === 0 ? (
        <p className="muted" style={{ fontSize: '0.83rem', margin: 0 }}>
          No settled micropayments yet. Fund the wallet on the Home tab, then open the Run tab and
          run a paid call. Its real Stellar Testnet transaction appears here.
        </p>
      ) : (
        <>
          <p className="muted ledger-note">
            Every settled row is a real Stellar Testnet transaction. Tap a row to verify it on Stellar Expert.
          </p>
          <ul className="ledger-list">
            {receipts.map((r) => {
              const main = (
                <>
                  <span className="ledger-dot" aria-hidden="true" />
                  <span className="ledger-main-text">
                    <span className="ledger-title">Settled</span>
                    <span className="ledger-sub">
                      <time dateTime={r.settledAt}>{formatTime(r.settledAt)}</time>
                      <span className="mono ledger-hash">{shorten(r.txHash)}</span>
                    </span>
                  </span>
                  <strong className="mono ledger-amount">{r.amount} XLM</strong>
                  <ExternalLink size={14} aria-hidden="true" />
                </>
              );
              return (
                <li key={r.txHash} className="ledger-row">
                  <ExplorerLink
                    kind="tx"
                    value={r.txHash}
                    className="ledger-row-main"
                    fallback={<div className="ledger-row-main">{main}</div>}
                  >
                    {main}
                    <span className="sr-only">Stellar Expert transaction</span>
                  </ExplorerLink>
                  <div className="ledger-row-meta">
                    <span className="mono ledger-challenge">
                      <span>{r.challengeId}</span>
                      <CopyButton value={r.challengeId} label="challenge ID" />
                    </span>
                    <span className="mono ledger-num">#{r.ledger ?? 'live'}</span>
                    <ShortId value={r.payer} kind="account" label="payer" />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
