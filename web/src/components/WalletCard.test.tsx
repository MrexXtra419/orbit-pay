import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { WalletCard } from './WalletCard';
import type { AgentState } from '../types';

const agent: AgentState = {
  publicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  balanceXlm: '9999.5000000',
  explorerUrl: 'https://stellar.expert/explorer/testnet/account/GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  canTestReplay: false,
  policy: {
    agentPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
    label: 'Test Agent',
    maxPerCallXlm: 0.5,
    maxSessionBudgetXlm: 2,
    spentXlm: 1.7,
    active: true,
    callsCount: 4,
    updatedAt: '2026-01-01T00:00:00Z',
  },
};

it('shows the not-funded state and fires onProvision', async () => {
  const onProvision = vi.fn();
  render(<WalletCard agent={null} busy={null} onProvision={onProvision} />);
  expect(screen.getByText('NOT FUNDED')).toBeInTheDocument();
  const btn = screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i });
  expect(btn).toBeEnabled();
  await userEvent.click(btn);
  expect(onProvision).toHaveBeenCalledTimes(1);
});

it('disables the button and shows progress text while provisioning', () => {
  render(<WalletCard agent={null} busy="provision" onProvision={vi.fn()} />);
  expect(screen.getByRole('button', { name: /Funding via Stellar Friendbot/i })).toBeDisabled();
});

it('shows the funded state with balance and budget usage', () => {
  render(<WalletCard agent={agent} busy={null} onProvision={vi.fn()} />);
  expect(screen.getByText('TESTNET LIVE')).toBeInTheDocument();
  expect(screen.getByText('9999.5000000 XLM')).toBeInTheDocument();
  expect(screen.getByText('1.70 / 2.00 XLM')).toBeInTheDocument();
  expect(screen.getByText('85% of session budget used')).toBeInTheDocument();
  expect(screen.getByText('4 calls settled')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /GAZKSA\.\.\.BW2WNS2U2|GAZKSA\.\.\./ })).toHaveAttribute(
    'href',
    `https://stellar.expert/explorer/testnet/account/${agent.publicKey}`
  );
  expect(screen.queryByRole('button', { name: /1-Click Fund/i })).not.toBeInTheDocument();
});

it('builds the agent link from publicKey, not the API explorerUrl', () => {
  render(
    <WalletCard agent={{ ...agent, explorerUrl: 'https://example.invalid/x' }} busy={null} onProvision={vi.fn()} />
  );
  const a = screen.getByRole('link', { name: /GAZKSA/ });
  expect(a).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/account/${agent.publicKey}`);
  expect(a).toHaveAttribute('target', '_blank');
  expect(a.getAttribute('rel')).toContain('noopener');
});
