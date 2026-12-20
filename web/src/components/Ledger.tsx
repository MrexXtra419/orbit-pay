import { ExternalLink } from 'lucide-react';
import { CopyButton } from './CopyButton';
import { ExplorerLink } from './ExplorerLink';
import { ShortId } from './ShortId';
import type { GatewayStatus } from '../types';

interface LedgerProps {
  gateway: GatewayStatus | null;
}

export function Ledger({ gateway }: LedgerProps) {
  return (
    <section className="card">
      <div className="card-header">
        <h2 className="card-title">Verified On-Chain Settlement Ledger</h2>
        <span className="badge">{gateway?.receipts.length ?? 0} RECEIPTS</span>
      </div>

      {!gateway || gateway.receipts.length === 0 ? (
        <p className="muted" style={{ fontSize: '0.83rem', margin: 0 }}>
          No settled micropayments yet. Fund an agent wallet and run any paid call above to
          see real Stellar Testnet transactions appear here.
        </p>
      ) : (
        <div className="table-wrap ledger-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Challenge ID</th>
                <th>Amount</th>
                <th>Ledger</th>
                <th>Payer</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {gateway.receipts.map((r) => (
                <tr key={r.txHash}>
                  <td className="mono" data-label="Challenge ID">
                    <span>{r.challengeId}</span> <CopyButton value={r.challengeId} label="challenge ID" />
                  </td>
                  <td className="mono" data-label="Amount">
                    <strong>{r.amount} XLM</strong>
                  </td>
                  <td className="mono" data-label="Ledger">#{r.ledger ?? 'live'}</td>
                  <td data-label="Payer">
                    <ShortId value={r.payer} label="payer" />
                  </td>
                  <td data-label="Proof">
                    <ExplorerLink kind="tx" value={r.txHash} className="mono">
                      Stellar Expert <ExternalLink size={11} />
                    </ExplorerLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
