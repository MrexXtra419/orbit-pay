import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Ledger } from './Ledger';
import type { GatewayStatus } from '../types';

const PAYER = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const mk = (i: number) => ({
  status: 'settled' as const, challengeId: `chal_${i}`, txHash: String(i).repeat(64).slice(0, 64),
  payer: PAYER, recipient: PAYER, amount: '0.25', asset: 'XLM', network: 'stellar:testnet',
  ledger: 4242 + i, settledAt: '2026-01-01T10:30:00Z', explorerUrl: 'https://example.invalid/tx',
});
const gw = (n: number): GatewayStatus => ({
  name: 'T', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: PAYER, merchantBalanceXlm: '1',
  merchantExplorerUrl: 'https://example.test', vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0', activeAgents: 0 },
  receipts: Array.from({ length: n }, (_, i) => mk(i + 1)),
});

it.each([
  [0, '0 RECEIPTS'],
  [1, '1 RECEIPT'],
  [2, '2 RECEIPTS'],
])('the Activity chip for %i receipts reads %s', (n, text) => {
  render(<Ledger gateway={gw(n)} />);
  expect(screen.getByText(text)).toBeInTheDocument();
});
