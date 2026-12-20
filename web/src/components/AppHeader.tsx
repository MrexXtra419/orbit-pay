import { Zap } from 'lucide-react';
import { PRODUCT_NAME } from '../brand';
import type { AgentState } from '../types';

const DASH = '–';
const RADIUS = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Share of the session budget already spent, clamped 0..1; 0 when unknown. */
export function arcFraction(agent: AgentState | null): number {
  if (!agent) return 0;
  const { spentXlm, maxSessionBudgetXlm } = agent.policy;
  if (!Number.isFinite(maxSessionBudgetXlm) || maxSessionBudgetXlm <= 0) return 0;
  const spent = Number.isFinite(spentXlm) && spentXlm > 0 ? spentXlm : 0;
  return Math.min(1, Math.max(0, spent / maxSessionBudgetXlm));
}

export function AppHeader({ agent }: { agent: AgentState | null }) {
  const fraction = arcFraction(agent);
  const left = agent
    ? Math.max(0, agent.policy.maxSessionBudgetXlm - agent.policy.spentXlm).toFixed(2)
    : DASH;
  const stats: Array<[string, string]> = [
    ['Balance', agent ? String(agent.balanceXlm) : DASH],
    ['Spent', agent ? agent.policy.spentXlm.toFixed(2) : DASH],
    ['Session budget', agent ? agent.policy.maxSessionBudgetXlm.toFixed(2) : DASH],
    ['Max per call (XLM)', agent ? agent.policy.maxPerCallXlm.toFixed(2) : DASH],
  ];

  return (
    <header className="app-header" data-testid="app-header">
      <div className="app-header-top">
        <span className="app-logo" aria-hidden="true">
          <Zap size={18} />
        </span>
        <h1 className="app-header-name">{PRODUCT_NAME}</h1>
        <span className="amber-pill">Testnet, no real money</span>
      </div>
      <div className="app-header-body">
        <div className="ring">
          <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden="true" focusable="false">
            <circle className="ring-track" cx="40" cy="40" r={RADIUS} />
            <circle
              className="ring-arc"
              data-testid="ring-arc"
              data-fraction={String(fraction)}
              cx="40"
              cy="40"
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
              transform="rotate(-90 40 40)"
            />
          </svg>
          <div className="ring-center" data-testid="ring-left">
            <span className="ring-value">{left}</span>
            <span className="ring-caption">left</span>
          </div>
        </div>
        <dl className="stat-grid">
          {stats.map(([label, value]) => (
            <div className="stat" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
