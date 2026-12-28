import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Ledger } from './Ledger';
import type { GatewayStatus } from '../types';

const PAYER = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const TX1 = 'a1b2c3' + 'd'.repeat(52) + '0f9e8d';
const TX2 = 'b'.repeat(64);
const gw = (receipts: GatewayStatus['receipts']): GatewayStatus => ({
  name: 'T', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: PAYER, merchantBalanceXlm: '1',
  merchantExplorerUrl: 'https://example.test', vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 }, receipts,
});
const mk = (txHash: string, challengeId: string, amount = '0.25') => ({
  status: 'settled' as const, challengeId, txHash, payer: PAYER, recipient: PAYER,
  amount, asset: 'XLM', network: 'stellar:testnet', ledger: 4242, settledAt: '2026-01-01T10:30:00Z',
  explorerUrl: 'https://example.invalid/tx',
});
const NOTE = 'Every settled row is a real Stellar Testnet transaction. Tap a row to verify it on Stellar Expert.';

it('renders no table, at any width, when there are receipts', () => {
  const { container } = render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  expect(container.querySelector('table')).toBeNull();
  expect(screen.queryByRole('table')).toBeNull();
});

it('renders one list item per receipt', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1'), mk(TX2, 'chal_2', '0.10')])} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.getByText('2 RECEIPTS')).toBeInTheDocument();
});

it('the row link opens the exact Testnet tx URL in a new tab, safely', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  const link = screen.getByRole('link', { name: /Stellar Expert/ });
  expect(link).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${TX1}`);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.getAttribute('rel')).toContain('noopener');
  expect(link.getAttribute('rel')).toContain('noreferrer');
});

it('the payer is a link to the Testnet account URL', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  const payer = screen.getByRole('link', { name: 'GAZKSA...WNS2U2' });
  expect(payer).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/account/${PAYER}`);
  expect(payer).toHaveAttribute('target', '_blank');
  expect(payer.getAttribute('rel')).toContain('noopener');
});

it('shows the short hash (first 6 + last 6), the amount, the title and the ledger number', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  const item = screen.getByRole('listitem');
  expect(within(item).getByText('a1b2c3...0f9e8d')).toBeInTheDocument();
  expect(within(item).getByText('0.25 XLM')).toBeInTheDocument();
  expect(within(item).getByText('#4242')).toBeInTheDocument();
  expect(within(item).getByText(/^Settled/)).toBeInTheDocument();
  expect(item.querySelector('time')).not.toBeNull();
});

it('shows the exact note once', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  expect(screen.getAllByText(NOTE)).toHaveLength(1);
});

it('keeps the challenge id with its copy button', () => {
  render(<Ledger gateway={gw([mk(TX1, 'chal_1')])} />);
  expect(screen.getByText('chal_1')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy challenge ID' })).toBeInTheDocument();
});

it('empty state is unchanged and has no list items or note', () => {
  render(<Ledger gateway={gw([])} />);
  expect(screen.getByText(/No settled micropayments yet\. Fund the wallet on the Home tab, then open the Run tab and run a paid call\. Its real Stellar Testnet transaction appears here\./)).toBeInTheDocument();
  expect(screen.getByText('0 RECEIPTS')).toBeInTheDocument();
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
});

it('links are never nested and buttons never sit inside links', () => {
  const { container } = render(<Ledger gateway={gw([mk(TX1, 'chal_1'), mk(TX2, 'chal_2')])} />);
  expect(container.querySelectorAll('a a')).toHaveLength(0);
  expect(container.querySelectorAll('a button')).toHaveLength(0);
});

it('a row without a tx hash has no tx link but still renders', () => {
  render(<Ledger gateway={gw([mk('', 'chal_x')])} />);
  expect(screen.getByText('chal_x')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Stellar Expert/ })).toBeNull();
});
