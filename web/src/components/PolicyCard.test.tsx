import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PolicyCard } from './PolicyCard';
import type { AgentState } from '../types';

function makeAgent(active: boolean, canTestReplay = true): AgentState {
  return {
    publicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
    balanceXlm: '100',
    explorerUrl: 'https://stellar.expert/explorer/testnet/account/GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
    canTestReplay,
    policy: {
      agentPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
      label: 'Test Agent',
      maxPerCallXlm: 0.5,
      maxSessionBudgetXlm: 2,
      spentXlm: 0,
      active,
      callsCount: 0,
      updatedAt: '2026-01-01T00:00:00Z',
    },
  };
}

function setup(agent: AgentState | null, busy: string | null = null) {
  const handlers = {
    onMaxPerCallChange: vi.fn(),
    onMaxBudgetChange: vi.fn(),
    onUpdatePolicy: vi.fn(),
    onReplay: vi.fn(),
  };
  render(
    <PolicyCard
      agent={agent}
      busy={busy}
      maxPerCallInput="0.50"
      maxBudgetInput="2.00"
      {...handlers}
    />
  );
  return handlers;
}

it('without an agent: ENFORCED badge, controls disabled, no revoke button', () => {
  setup(null);
  expect(screen.getByText('ENFORCED')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Update Caps' })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: /Revoke Agent/ })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Max Per Call (XLM)')).toHaveValue(0.5);
  expect(screen.getByLabelText('Session Budget (XLM)')).toHaveValue(2);
});

it('active policy shows Revoke and calls onUpdatePolicy({active:false})', async () => {
  const h = setup(makeAgent(true));
  await userEvent.click(screen.getByRole('button', { name: /Revoke Agent \(Kill-Switch\)/ }));
  expect(h.onUpdatePolicy).toHaveBeenCalledWith({ active: false });
});

it('revoked policy shows REVOKED and Re-Enable, calling onUpdatePolicy({active:true})', async () => {
  const h = setup(makeAgent(false));
  expect(screen.getByText('REVOKED')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Revoke Agent/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Re-Enable Agent Authority/ }));
  expect(h.onUpdatePolicy).toHaveBeenCalledWith({ active: true });
});

it('update, reset and replay callbacks fire', async () => {
  const h = setup(makeAgent(true, true));
  await userEvent.click(screen.getByRole('button', { name: 'Update Caps' }));
  expect(h.onUpdatePolicy).toHaveBeenLastCalledWith();
  await userEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(h.onUpdatePolicy).toHaveBeenLastCalledWith({ resetSpent: true });
  await userEvent.click(screen.getByRole('button', { name: /Test Replay Attack Defense/ }));
  expect(h.onReplay).toHaveBeenCalledTimes(1);
});

it('replay is disabled when canTestReplay is false', () => {
  setup(makeAgent(true, false));
  expect(screen.getByRole('button', { name: /Test Replay Attack Defense/ })).toBeDisabled();
});

it('disables controls while busy', () => {
  setup(makeAgent(true, true), 'policy');
  expect(screen.getByRole('button', { name: 'Update Caps' })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Revoke Agent/ })).toBeDisabled();
});

it('input changes call the change handlers', async () => {
  const h = setup(makeAgent(true));
  await userEvent.type(screen.getByLabelText('Max Per Call (XLM)'), '1');
  expect(h.onMaxPerCallChange).toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText('Session Budget (XLM)'), '1');
  expect(h.onMaxBudgetChange).toHaveBeenCalled();
});
