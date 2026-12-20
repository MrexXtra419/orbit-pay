import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { PolicyCard } from './PolicyCard';
import { PRICES } from './EndpointsCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
function makeAgent(active = true): AgentState {
  return {
    publicKey: KEY, balanceXlm: '100', explorerUrl: 'x', canTestReplay: true,
    policy: {
      agentPublicKey: KEY, label: 'T', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
      spentXlm: 0, active, callsCount: 0, updatedAt: '2026-01-01T00:00:00Z',
    },
  };
}

type Handlers = {
  onMaxPerCallChange: (v: string) => void;
  onMaxBudgetChange: (v: string) => void;
  onUpdatePolicy: (o?: { active?: boolean; resetSpent?: boolean }) => void;
  onReplay: () => void;
};
function Harness({ initial, handlers, agent }: { initial: string; handlers: Handlers; agent: AgentState | null }) {
  const [cap, setCap] = useState(initial);
  return (
    <PolicyCard
      agent={agent} busy={null} maxPerCallInput={cap} maxBudgetInput="2.00"
      onMaxPerCallChange={(v) => { handlers.onMaxPerCallChange(v); setCap(v); }}
      onMaxBudgetChange={handlers.onMaxBudgetChange}
      onUpdatePolicy={handlers.onUpdatePolicy}
      onReplay={handlers.onReplay}
    />
  );
}
function setup(cap = '0.50', agent: AgentState | null = makeAgent()) {
  const handlers = {
    onMaxPerCallChange: vi.fn(), onMaxBudgetChange: vi.fn(), onUpdatePolicy: vi.fn(), onReplay: vi.fn(),
  };
  const view = render(<Harness initial={cap} handlers={handlers as unknown as Handlers} agent={agent} />);
  return { handlers, ...view };
}
const side = (container: HTMLElement, price: string) =>
  container.querySelector(`[data-price="${price}"]`)?.getAttribute('data-side');
const sides = (c: HTMLElement) => [side(c, '0.10'), side(c, '0.25'), side(c, '0.80')];

it('the real prices come from the endpoints card', () => {
  expect(PRICES).toEqual({ brief: 0.25, stream: 0.1, cap: 0.8 });
});

it('both cards have their headings', () => {
  setup();
  expect(screen.getByRole('heading', { name: 'Spending caps' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Safety' })).toBeInTheDocument();
});

it('the ruler shows Allowed and Blocked labels and an aria-label that names the cap', () => {
  setup();
  expect(screen.getByText('Allowed')).toBeInTheDocument();
  expect(screen.getByText('Blocked')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /0\.50 XLM/ })).toBeInTheDocument();
});

it('cap 0.50: 0.10 and 0.25 allowed, 0.80 blocked', () => {
  const { container } = setup('0.50');
  expect(sides(container)).toEqual(['allowed', 'allowed', 'blocked']);
});

it('changing the cap input to 1.00 makes all allowed; to 0.05 all blocked', async () => {
  const { container } = setup('0.50');
  const input = screen.getByLabelText('Max Per Call (XLM)');
  await userEvent.clear(input);
  await userEvent.type(input, '1.00');
  expect(sides(container)).toEqual(['allowed', 'allowed', 'allowed']);
  await userEvent.clear(input);
  await userEvent.type(input, '0.05');
  expect(sides(container)).toEqual(['blocked', 'blocked', 'blocked']);
});

it('a price exactly equal to the cap is allowed (the policy blocks only above the cap)', () => {
  const { container } = setup('0.25');
  expect(sides(container)).toEqual(['allowed', 'allowed', 'blocked']);
});

it('an empty or invalid cap blocks everything without crashing', () => {
  const { container } = setup('');
  expect(sides(container)).toEqual(['blocked', 'blocked', 'blocked']);
});

it('Revoke has the red outline class and lives in the Safety card with the replay test', () => {
  setup();
  const revoke = screen.getByRole('button', { name: /Revoke Agent \(Kill-Switch\)/ });
  expect(revoke).toHaveClass('btn-danger-outline');
  // Must stay reachable without opening any collapsed <details>.
  expect(revoke.closest('details')).toBeNull();
  expect(screen.getByRole('button', { name: /Test Replay Attack Defense \(409\)/ }).closest('details')).toBeNull();
  const safety = screen.getByRole('heading', { name: 'Safety' }).closest('section')!;
  expect(within(safety).getByRole('button', { name: /Revoke Agent/ })).toBe(revoke);
  expect(within(safety).getByRole('button', { name: /Test Replay Attack Defense \(409\)/ })).toBeInTheDocument();
  const caps = screen.getByRole('heading', { name: 'Spending caps' }).closest('section')!;
  expect(within(caps).getByLabelText('Max Per Call (XLM)')).toBeInTheDocument();
  expect(within(caps).getByRole('button', { name: 'Update Caps' })).toBeInTheDocument();
  expect(within(caps).getByRole('button', { name: /Reset/ })).toBeInTheDocument();
});

it('Update Caps, Reset, Revoke and Replay call the same handlers as before', async () => {
  const { handlers } = setup();
  await userEvent.click(screen.getByRole('button', { name: 'Update Caps' }));
  expect(handlers.onUpdatePolicy).toHaveBeenLastCalledWith();
  await userEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(handlers.onUpdatePolicy).toHaveBeenLastCalledWith({ resetSpent: true });
  await userEvent.click(screen.getByRole('button', { name: /Revoke Agent/ }));
  expect(handlers.onUpdatePolicy).toHaveBeenLastCalledWith({ active: false });
  await userEvent.click(screen.getByRole('button', { name: /Test Replay Attack Defense/ }));
  expect(handlers.onReplay).toHaveBeenCalledTimes(1);
});

it('shows the last replay result with a 409 badge when given', () => {
  render(
    <PolicyCard agent={makeAgent()} busy={null} maxPerCallInput="0.50" maxBudgetInput="2.00"
      onMaxPerCallChange={vi.fn()} onMaxBudgetChange={vi.fn()} onUpdatePolicy={vi.fn()} onReplay={vi.fn()}
      replayResult={{ httpStatus: 409, message: 'Duplicate settlement blocked.' }} />
  );
  expect(screen.getByText('Duplicate settlement blocked.')).toBeInTheDocument();
  expect(screen.getByText('409 Conflict')).toBeInTheDocument();
});
