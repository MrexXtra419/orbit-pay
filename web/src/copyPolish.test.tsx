import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { NextUpCard } from './components/NextUpCard';
import { Ledger } from './components/Ledger';
import { Inspector } from './components/Inspector';
import { STEPS } from './components/TryItSteps';
import { NEED_AGENT_MESSAGE } from './errors';
import { PRODUCT_NAME } from './brand';
import type { CallStatus } from './components/EndpointsCard';

const WAKE = 'Waking the server. The first call after a pause can take up to a minute.';
const noop = () => {};

function nextUp(callStatus: CallStatus, capResult: { reason: string; spentDelta: number } | null = null, max: number | null = 0.5) {
  return (
    <NextUpCard
      fundDone
      paidCallDone
      capTested={false}
      busy={null}
      callStatus={callStatus}
      capResult={capResult}
      maxPerCallXlm={max}
      latestReceipt={null}
      onFund={noop}
      onPaidCall={noop}
      onCapTest={noop}
      onGoTab={noop}
    />
  );
}

it('blocked text names the unit for both amounts', () => {
  render(nextUp({ kind: 'blocked' }, { reason: 'x', spentDelta: 0 }));
  expect(screen.getByTestId('next-status')).toHaveTextContent(
    'Blocked before signing. 0.80 XLM is over your 0.50 XLM cap. No money moved.'
  );
});

it('pay step says Testnet payment, not "real" payment', () => {
  expect(STEPS[1].hint).toBe('Pay for the 0.25 XLM market brief with a Testnet payment.');
});

it('empty ledger tells the next action without "above"', () => {
  render(<Ledger gateway={null} />);
  const p = screen.getByText(/No settled micropayments yet\./);
  expect(p.textContent).toBe(
    'No settled micropayments yet. Fund the wallet on the Home tab, then open the Run tab and run a paid call. Its real Stellar Testnet transaction appears here.'
  );
  expect(p.textContent).not.toMatch(/above|below/);
});

it('empty inspector tells the next action without "above"', () => {
  render(<Inspector lastRun={null} activeTab="data" onTabChange={noop} />);
  const p = screen.getByText(/Open the Run tab and run a paid call/);
  expect(p.textContent).not.toMatch(/above|below/);
});

it('the need-an-agent message has no step number', () => {
  expect(NEED_AGENT_MESSAGE).toBe('There is no agent wallet yet. Fund one on the Home tab, then try again.');
  expect(NEED_AGENT_MESSAGE).not.toMatch(/Step \d/);
});



beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          name: 'T', network: 'stellar:testnet', protocol: 'mpp', merchantPublicKey: 'G',
          merchantBalanceXlm: '1', merchantExplorerUrl: 'https://stellar.expert/x', vaultContractId: null,
          stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 }, receipts: [],
        })
      )
    )
  );
});
afterEach(() => vi.unstubAllGlobals());

it('the intro points to the Next up card, not "4 steps below"', async () => {
  render(<App />);
  await act(async () => {});
  const p = screen.getByText(new RegExp(`${PRODUCT_NAME} lets an AI agent pay`));
  expect(p.textContent).toContain('Built for judges and developers: follow the steps in Next up.');
  expect(p.textContent).not.toMatch(/steps below/);
});

it('Home status shows the waking notice only after 3000 ms of running', () => {
  vi.useFakeTimers();
  try {
    const { rerender } = render(nextUp({ kind: 'running' }));
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.queryByText(WAKE)).toBeNull();
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByText(WAKE).closest('[role="status"]')).not.toBeNull();
    rerender(nextUp({ kind: 'idle' }));
    expect(screen.queryByText(WAKE)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
