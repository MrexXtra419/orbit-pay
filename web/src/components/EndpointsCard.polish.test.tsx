import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EndpointsCard } from './EndpointsCard';
import type { CallStatus } from './EndpointsCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const agent: AgentState = {
  publicKey: KEY,
  balanceXlm: '100',
  explorerUrl: 'https://example.test',
  policy: {
    agentPublicKey: KEY, label: 't', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
    spentXlm: 0, active: true, callsCount: 0, updatedAt: '2026-01-01T00:00:00Z',
  },
};
const WAKE = 'Waking the server. The first call after a pause can take up to a minute.';

function ui(callStatus: CallStatus) {
  return (
    <EndpointsCard
      agent={agent}
      busy={callStatus.kind === 'running' ? '/api/ai/analyze' : null}
      auditTarget=""
      auditNetwork="stellar:testnet"
      streamChunks={[]}
      callStatus={callStatus}
      onAuditTargetChange={vi.fn()}
      onAuditNetworkChange={vi.fn()}
      onRunCall={vi.fn()}
      onStream={vi.fn()}
    />
  );
}

it('heading has no stale number and is short', () => {
  render(ui({ kind: 'idle' }));
  const h = screen.getByRole('heading', { level: 2 });
  expect(h).toHaveTextContent(/^Metered Stellar APIs$/);
  expect(h.textContent).not.toMatch(/\d\./);
});

it('keeps the Testnet payments / Mainnet data note as a separate sub line', () => {
  render(ui({ kind: 'idle' }));
  expect(screen.getByText('(Testnet Payments; Mainnet & Testnet Data)')).toHaveClass('card-sub');
});

it('address and network have visible labels tied to their controls', () => {
  render(ui({ kind: 'idle' }));
  const addr = screen.getByLabelText('Account address');
  expect(addr.tagName).toBe('INPUT');
  expect(document.querySelector(`label[for="${addr.id}"]`)).toHaveTextContent('Account address');
  const net = screen.getByLabelText('Network');
  expect(net.tagName).toBe('SELECT');
  expect(document.querySelector(`label[for="${net.id}"]`)).toHaveTextContent('Network');
  // the older accessible names still work
  expect(screen.getByLabelText('Stellar address to audit')).toBe(addr);
  expect(screen.getByLabelText('Target network')).toBe(net);
});

it('failed call status carries the error class (solid red)', () => {
  render(ui({ kind: 'error', message: 'Call failed' }));
  expect(screen.getByTestId('call-status')).toHaveClass('call-status--error');
});

it('idle and done call status do not carry the error class', () => {
  render(ui({ kind: 'idle' }));
  expect(screen.getByTestId('call-status')).not.toHaveClass('call-status--error');
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('shows the waking notice only after 3000 ms of running, and removes it when the call ends', () => {
  const { rerender } = render(ui({ kind: 'running' }));
  expect(screen.getByText(/Running: waiting for the API/)).toBeInTheDocument();
  act(() => void vi.advanceTimersByTime(2000));
  expect(screen.queryByText(WAKE)).toBeNull();
  act(() => void vi.advanceTimersByTime(1000));
  const note = screen.getByText(WAKE);
  expect(note.closest('[role="status"]')).not.toBeNull();
  expect(note.closest('[aria-live="polite"]')).not.toBeNull();
  rerender(ui({ kind: 'success', label: 'x', amount: '0.25' }));
  expect(screen.queryByText(WAKE)).toBeNull();
});

it('the timer restarts for the next call', () => {
  const { rerender } = render(ui({ kind: 'running' }));
  act(() => void vi.advanceTimersByTime(3500));
  rerender(ui({ kind: 'idle' }));
  rerender(ui({ kind: 'running' }));
  expect(screen.queryByText(WAKE)).toBeNull();
  act(() => void vi.advanceTimersByTime(3000));
  expect(screen.getByText(WAKE)).toBeInTheDocument();
});
