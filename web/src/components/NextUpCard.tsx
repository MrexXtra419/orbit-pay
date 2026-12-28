import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { txUrl } from '../explorer';
import { STEPS, TryItSteps, currentStepIndex } from './TryItSteps';
import { PRICES } from './EndpointsCard';
import { WakingNotice } from './WakingNotice';
import type { CallStatus, CapResult } from './EndpointsCard';
import type { MppReceipt } from '../types';

type TargetTab = 'run' | 'caps' | 'activity';

interface NextUpCardProps {
  fundDone: boolean;
  paidCallDone: boolean;
  capTested: boolean;
  busy: string | null;
  callStatus: CallStatus;
  capResult: CapResult | null;
  /** The agent's per-call cap in XLM (null before funding). */
  maxPerCallXlm: number | null;
  /** Newest settled receipt (used by step 4). */
  latestReceipt: MppReceipt | null;
  onFund: () => void;
  onPaidCall: () => void;
  onCapTest: () => void;
  onGoTab: (tab: TargetTab) => void;
}

export function NextUpCard({
  fundDone,
  paidCallDone,
  capTested,
  busy,
  callStatus,
  capResult,
  maxPerCallXlm,
  latestReceipt,
  onFund,
  onPaidCall,
  onCapTest,
  onGoTab,
}: NextUpCardProps) {
  const current = currentStepIndex({ fundDone, paidCallDone, capTested });
  const step = STEPS[current];
  const anyBusy = busy !== null;

  const blocked = callStatus.kind === 'blocked';
  let statusText = step.hint;
  if (blocked) {
    if (!capResult) {
      statusText = 'Blocked: this call stopped at the spending cap.';
    } else if (capResult.spentDelta === 0 && maxPerCallXlm !== null) {
      statusText = `Blocked before signing. ${PRICES.cap.toFixed(2)} XLM is over your ${maxPerCallXlm.toFixed(2)} XLM cap. No money moved.`;
    } else if (capResult.spentDelta === 0) {
      statusText = 'Blocked before signing. No money moved.';
    } else {
      statusText = `Blocked by the cap. ${capResult.spentDelta.toFixed(2)} XLM was spent by this call.`;
    }
  }

  let primary: ReactNode;
  let secondary: [string, TargetTab] | null = null;
  if (current === 0) {
    primary = (
      <button type="button" className="btn btn-primary next-btn" data-testid="next-primary" disabled={anyBusy} onClick={onFund}>
        {busy === 'provision' ? 'Funding...' : 'Fund wallet'}
      </button>
    );
  } else if (current === 1) {
    primary = (
      <button type="button" className="btn btn-primary next-btn" data-testid="next-primary" disabled={anyBusy} onClick={onPaidCall}>
        {busy === '/api/ai/analyze' ? 'Settling...' : 'Run the paid call'}
      </button>
    );
    secondary = ['Open Run', 'run'];
  } else if (current === 2) {
    primary = (
      <button type="button" className="btn btn-primary next-btn" data-testid="next-primary" disabled={anyBusy} onClick={onCapTest}>
        {busy === '/api/ai/deep-audit' ? 'Testing...' : 'Run the over-cap call'}
      </button>
    );
    secondary = ['Open Caps', 'caps'];
  } else {
    const href = txUrl(latestReceipt?.txHash);
    primary = href ? (
      <a
        className="btn btn-primary next-btn"
        data-testid="next-primary"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        Verify on Stellar Expert
      </a>
    ) : (
      <button type="button" className="btn btn-primary next-btn" data-testid="next-primary" disabled>
        Verify on Stellar Expert
      </button>
    );
    secondary = ['Open Activity', 'activity'];
  }

  const nextLabel = current < 3 ? STEPS[current + 1].label : null;

  return (
    <section className="card next-card" aria-label="Next up" data-testid="next-up">
      <div className="next-head">
        <span className="next-label">Next up</span>
        <span className="step-chip" data-testid="next-chip">
          Step {current + 1} of 4
        </span>
      </div>
      <TryItSteps fundDone={fundDone} paidCallDone={paidCallDone} capTested={capTested} />
      <h3 className="next-title">{step.label}</h3>
      <div
        className={`next-status${blocked ? ' next-status--bad' : ''}`}
        data-testid="next-status"
        role="status"
      >
        {statusText}
      </div>
      <WakingNotice running={callStatus.kind === 'running'} />
      {current === 3 && !latestReceipt && (
        <p className="next-note">Run a paid call first to get a receipt link.</p>
      )}
      <div className="next-actions">
        {primary}
        {secondary && (
          <button
            type="button"
            className="btn btn-outline next-btn"
            onClick={() => onGoTab(secondary![1])}
          >
            {secondary[0]} <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="next-foot" data-testid="next-footnote">
        {nextLabel ? `Next: ${nextLabel}` : 'Last step'}
      </p>
    </section>
  );
}
