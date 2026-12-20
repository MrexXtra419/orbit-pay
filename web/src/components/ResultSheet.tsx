import { useEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { ExplorerLink } from './ExplorerLink';
import { shorten } from './ShortId';

export interface SheetInfo {
  title: string;
  amount: string;
  ledger: number | string;
  txHash: string;
}

interface Props extends SheetInfo {
  onClose: () => void;
  /** Element to give focus back to on close; defaults to whatever had focus when the sheet opened. */
  returnFocusTo?: HTMLElement | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ResultSheet({ title, amount, ledger, txHash, onClose, returnFocusTo }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = returnFocusTo ?? (document.activeElement as HTMLElement | null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    doneRef.current?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
      }
    }
    // If focus ever leaves the sheet (for example the opener was re-enabled), pull it back.
    function onFocusIn(e: FocusEvent) {
      const sheet = sheetRef.current;
      if (sheet && e.target instanceof Node && !sheet.contains(e.target)) doneRef.current?.focus();
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
      document.body.style.overflow = previousOverflow;
      if (opener && opener.isConnected && !(opener as HTMLButtonElement).disabled) opener.focus();
    };
    // Runs once per open: the sheet is mounted only while it is showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function trapTab(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab') return;
    const items = Array.from(sheetRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !sheetRef.current?.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !sheetRef.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }

  function onBackdrop(e: ReactMouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="sheet-backdrop" data-testid="sheet-backdrop" onClick={onBackdrop}>
      <div
        ref={sheetRef}
        className="result-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-sheet-title"
        onKeyDown={trapTab}
      >
        <CheckCircle2 className="sheet-check" size={48} aria-hidden="true" />
        <h2 id="result-sheet-title" className="sheet-title">
          {title}
        </h2>
        <p className="sheet-amount">
          {amount} <span>XLM</span>
        </p>
        <span className="sheet-chip">Settled on Stellar Testnet</span>
        <p className="sheet-ledger mono">
          Ledger #{ledger} · tx {shorten(txHash)}
        </p>
        <ExplorerLink kind="tx" value={txHash} className="btn btn-primary btn-full sheet-verify">
          Verify on Stellar Expert <ExternalLink size={14} aria-hidden="true" />
        </ExplorerLink>
        <button ref={doneRef} type="button" className="btn btn-outline btn-full" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
