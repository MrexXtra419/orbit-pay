import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WalletCard } from './WalletCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const withCalls = (callsCount: number): AgentState => ({
  publicKey: KEY, balanceXlm: '10', explorerUrl: 'https://example.test', canTestReplay: false,
  policy: {
    agentPublicKey: KEY, label: 'a', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2, spentXlm: 0,
    active: true, callsCount, updatedAt: '2026-01-01T00:00:00Z',
  },
});

it.each([
  [0, '0 calls settled'],
  [1, '1 call settled'],
  [2, '2 calls settled'],
])('callsCount %i reads %s', (n, text) => {
  render(<WalletCard agent={withCalls(n)} busy={null} onProvision={vi.fn()} />);
  expect(screen.getByText(text)).toBeInTheDocument();
});
