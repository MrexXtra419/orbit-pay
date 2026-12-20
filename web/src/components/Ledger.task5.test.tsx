import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Ledger } from './Ledger';
import type { GatewayStatus } from '../types';

const PAYER = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const TX = 'b'.repeat(64);
const gw = (receipts: GatewayStatus['receipts']): GatewayStatus => ({
  name: 'T', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: PAYER, merchantBalanceXlm: '1',
  merchantExplorerUrl: 'https://example.test', vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 }, receipts,
});
const row = {
  status: 'settled' as const, challengeId: 'chal_test_1', txHash: TX, payer: PAYER, recipient: PAYER,
  amount: '0.25', asset: 'XLM', network: 'stellar:testnet', ledger: 4242, settledAt: 'x', explorerUrl: 'https://example.test/tx',
};

it('every td has a data-label that matches its column header text', () => {
  render(<Ledger gateway={gw([row])} />);
  const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
  expect(heads).toEqual(['Challenge ID', 'Amount', 'Ledger', 'Payer', 'Proof']);
  const cells = screen.getAllByRole('cell');
  expect(cells).toHaveLength(5);
  cells.forEach((c, i) => expect(c).toHaveAttribute('data-label', heads[i]!));
});

it('there is exactly one table (one DOM) and the empty state line stays', () => {
  const { rerender } = render(<Ledger gateway={gw([row])} />);
  expect(screen.getAllByRole('table')).toHaveLength(1);
  rerender(<Ledger gateway={gw([])} />);
  expect(screen.getByText(/No settled micropayments yet/)).toBeInTheDocument();
});

it('the payer is a short id with a copy button; the challenge id keeps its full text and has a copy button', async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<Ledger gateway={gw([row])} />);
  const payerCell = screen.getAllByRole('cell')[3]!;
  expect(within(payerCell).getByText('GAZKSA...WNS2U2')).toBeInTheDocument();
  expect(payerCell.querySelector('.short-id')).not.toBeNull();
  await user.click(within(payerCell).getByRole('button', { name: 'Copy payer' }));
  expect(writeText).toHaveBeenCalledWith(PAYER);
  const idCell = screen.getAllByRole('cell')[0]!;
  expect(within(idCell).getByText('chal_test_1')).toBeInTheDocument();
  await user.click(within(idCell).getByRole('button', { name: 'Copy challenge ID' }));
  expect(writeText).toHaveBeenCalledWith('chal_test_1');
});

it('the explorer link is still the exact transaction URL', () => {
  render(<Ledger gateway={gw([row])} />);
  expect(screen.getByRole('link', { name: /Stellar Expert/ })).toHaveAttribute(
    'href',
    `https://stellar.expert/explorer/testnet/tx/${TX}`
  );
});
