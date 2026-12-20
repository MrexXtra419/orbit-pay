import { shorten } from './ShortId';
import type { MppReceipt } from '../types';

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function LatestReceipt({ receipt, onOpen }: { receipt: MppReceipt | null; onOpen: () => void }) {
  if (!receipt) {
    return (
      <div className="latest-receipt latest-receipt--empty" data-testid="latest-receipt">
        <span className="latest-label">Latest receipt</span>
        <span className="muted">No settled receipts yet.</span>
      </div>
    );
  }
  return (
    <button type="button" className="latest-receipt" data-testid="latest-receipt" onClick={onOpen}>
      <span className="latest-label">Latest receipt</span>
      <span className="mono latest-hash">{shorten(receipt.txHash)}</span>
      <span className="mono latest-amount">{receipt.amount} XLM</span>
      <span className="latest-time">{formatTime(receipt.settledAt)}</span>
    </button>
  );
}
