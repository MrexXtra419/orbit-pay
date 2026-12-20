import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { WalletCard } from './WalletCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
function makeAgent(active = true): AgentState {
  return {
    publicKey: KEY,
    balanceXlm: '9999.5000000',
    explorerUrl: 'https://example.invalid/x',
    canTestReplay: false,
    policy: {
      agentPublicKey: KEY, label: 'Test Agent', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
      spentXlm: 0.25, active, callsCount: 1, updatedAt: '2026-01-01T00:00:00Z',
    },
  };
}
afterEach(() => vi.unstubAllGlobals());

it('empty: Testnet-only helper line and exactly one primary action', () => {
  const { container } = render(<WalletCard agent={null} busy={null} onProvision={vi.fn()} />);
  expect(screen.getByText('Testnet money only: no real funds are used.')).toBeInTheDocument();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(container.querySelectorAll('.btn-primary')).toHaveLength(1);
  expect(screen.queryByText(/Frozen:/)).not.toBeInTheDocument();
});

it('funded: balance uses the hero class and shows the XLM unit', () => {
  render(<WalletCard agent={makeAgent()} busy={null} onProvision={vi.fn()} />);
  const bal = screen.getByText('9999.5000000 XLM');
  expect(bal).toHaveClass('balance-hero');
  expect(screen.getByText('Live Testnet Balance')).toBeInTheDocument();
  expect(screen.getByText('TESTNET LIVE')).toBeInTheDocument();
});

it('funded: ShortId link has the exact account URL and copy button copies the full key', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  render(<WalletCard agent={makeAgent()} busy={null} onProvision={vi.fn()} />);
  expect(screen.getByRole('link', { name: /GAZKSA/ })).toHaveAttribute(
    'href',
    `https://stellar.expert/explorer/testnet/account/${KEY}`
  );
  await userEvent.click(screen.getByRole('button', { name: /^Copy/ }));
  expect(writeText).toHaveBeenCalledWith(KEY);
});

it('frozen line shows when policy is inactive and is absent when active', () => {
  const { rerender } = render(<WalletCard agent={makeAgent(false)} busy={null} onProvision={vi.fn()} />);
  const line = screen.getByText('Frozen: this agent cannot spend until it is re-enabled.');
  expect(line.closest('.status-badge--error')).not.toBeNull();
  expect(screen.getByText('TESTNET LIVE')).toBeInTheDocument();
  rerender(<WalletCard agent={makeAgent(true)} busy={null} onProvision={vi.fn()} />);
  expect(screen.queryByText(/Frozen:/)).not.toBeInTheDocument();
});
