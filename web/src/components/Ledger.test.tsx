import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Ledger } from './Ledger';
import type { GatewayStatus } from '../types';

const base: GatewayStatus = {
  name: 'Test Gateway',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000',
  merchantExplorerUrl: 'https://example.test',
  vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
  receipts: [],
};

it('shows the empty state when there is no gateway or no receipts', () => {
  const { rerender } = render(<Ledger gateway={null} />);
  expect(screen.getByText(/No settled micropayments yet/)).toBeInTheDocument();
  expect(screen.getByText('0 RECEIPTS')).toBeInTheDocument();
  rerender(<Ledger gateway={base} />);
  expect(screen.getByText(/No settled micropayments yet/)).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('renders a receipt row', () => {
  render(
    <Ledger
      gateway={{
        ...base,
        receipts: [
          {
            status: 'settled',
            challengeId: 'chal_test_1',
            txHash: 'b'.repeat(64),
            payer: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
            recipient: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
            amount: '0.25',
            asset: 'XLM',
            network: 'stellar:testnet',
            ledger: 4242,
            settledAt: '2026-01-01T00:00:00Z',
            explorerUrl: 'https://example.test/tx/b',
          },
        ],
      }}
    />
  );
  expect(screen.getByText('1 RECEIPTS')).toBeInTheDocument();
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getByText('chal_test_1')).toBeInTheDocument();
  expect(screen.getByText('0.25 XLM')).toBeInTheDocument();
  expect(screen.getByText('#4242')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Stellar Expert/ })).toHaveAttribute('href', 'https://example.test/tx/b');
});
