import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PolicyCard } from './PolicyCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
function makeAgent(active: boolean, spent = 0.25, budget = 2): AgentState {
  return {
    publicKey: KEY, balanceXlm: '100', explorerUrl: 'x', canTestReplay: true,
    policy: {
      agentPublicKey: KEY, label: 'T', maxPerCallXlm: 0.5, maxSessionBudgetXlm: budget,
      spentXlm: spent, active, callsCount: 0, updatedAt: '2026-01-01T00:00:00Z',
    },
  };
}
function setup(agent: AgentState | null) {
  return render(
    <PolicyCard agent={agent} busy={null} maxPerCallInput="0.50" maxBudgetInput="2.00"
      onMaxPerCallChange={vi.fn()} onMaxBudgetChange={vi.fn()} onUpdatePolicy={vi.fn()} onReplay={vi.fn()} />
  );
}

it('status banner region is always mounted and polite', () => {
  const { rerender, container } = setup(null);
  const region = () => container.querySelector('[data-testid="policy-status"]')!;
  expect(region()).toHaveAttribute('role', 'status');
  expect(region()).toHaveAttribute('aria-live', 'polite');
  expect(region()).toHaveTextContent('No agent yet: fund the wallet to set caps.');
  const props = { busy: null, maxPerCallInput: '0.50', maxBudgetInput: '2.00',
    onMaxPerCallChange: vi.fn(), onMaxBudgetChange: vi.fn(), onUpdatePolicy: vi.fn(), onReplay: vi.fn() };
  rerender(<PolicyCard agent={makeAgent(true)} {...props} />);
  expect(region()).toHaveTextContent('Enforced: calls over the caps are blocked.');
  expect(region().querySelector('.status-badge--ok')).not.toBeNull();
  rerender(<PolicyCard agent={makeAgent(false)} {...props} />);
  expect(region()).toHaveTextContent('Revoked: all spending by this agent is blocked.');
  expect(region().querySelector('.status-badge--error')).not.toBeNull();
  // old badges unchanged
  expect(screen.getByText('REVOKED')).toBeInTheDocument();
});

it('no-agent banner uses the neutral info variant', () => {
  const { container } = setup(null);
  expect(container.querySelector('.status-badge--info')).not.toBeNull();
  expect(screen.getByText('ENFORCED')).toBeInTheDocument();
});

it('meter has progressbar aria values and visible text', () => {
  setup(makeAgent(true, 0.25, 2));
  const bar = screen.getByRole('progressbar');
  expect(bar).toHaveAttribute('aria-valuemin', '0');
  expect(bar).toHaveAttribute('aria-valuemax', '100');
  expect(bar).toHaveAttribute('aria-valuenow', '13');
  expect(bar).toHaveAttribute('aria-valuetext', '0.25 of 2.00 XLM used');
  expect(screen.getByText('0.25 of 2.00 XLM used (13%)')).toBeInTheDocument();
  expect(screen.queryByText('Over budget')).not.toBeInTheDocument();
});

it('Over budget text only when spent exceeds budget; near-limit class kept', () => {
  const { container } = setup(makeAgent(true, 3, 2));
  expect(screen.getByText('Over budget')).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  expect(container.querySelector('.progress-fill.near-limit')).not.toBeNull();
});

it('near-limit class at 80% and not below', () => {
  const { container, unmount } = setup(makeAgent(true, 1.6, 2));
  expect(container.querySelector('.progress-fill.near-limit')).not.toBeNull();
  unmount();
  const r = setup(makeAgent(true, 1.0, 2));
  expect(r.container.querySelector('.progress-fill.near-limit')).toBeNull();
});

it('helper line sits under the kill-switch button (in the Details of the same card) and does not repeat its label', () => {
  setup(makeAgent(true));
  const helper = screen.getByText(
    'Stops this agent from spending at once. Re-enabling lets it spend again within the caps.'
  );
  const btn = screen.getByRole('button', { name: /Revoke Agent \(Kill-Switch\)/ });
  expect(btn.compareDocumentPosition(helper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(helper.closest('.safety-card')).toBe(btn.closest('.safety-card'));
});
