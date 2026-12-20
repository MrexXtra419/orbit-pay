import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only: Testnet, fake keys, mocked fetch. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const status = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 }, receipts: [],
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0, active: true, callsCount: 0, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const hash = (n: number) => String(n).repeat(64).slice(0, 64);
const trace = (tag: string) => [{ step: `1. ${tag}`, status: 402, detail: {} }];

let mode: 'ok' | 'blocked' | 'fail' = 'ok';
let runs = 0;
let amount = '0.2500000';

beforeEach(() => {
  mode = 'ok';
  runs = 0;
  amount = '0.2500000';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        runs += 1;
        if (mode === 'blocked') return json({ status: 'policy_blocked', reason: 'Per-call cap exceeded', policy });
        if (mode === 'fail') return json({ status: 'error', error: 'Call failed upstream' }, 500);
        return json({
          status: 'settled',
          data: { content: 'chunk' },
          wireTrace: trace(`run ${runs}`),
          receipt: {
            status: 'settled', challengeId: 'c', txHash: hash(runs), payer: AGENT_KEY, recipient: 'G',
            amount, asset: 'XLM', network: 'stellar:testnet', ledger: 100 + runs, settledAt: 'x',
            explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
          },
          policy,
        });
      }
      return json(status);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

async function fund() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
}

it('opens a result sheet with the receipt amount after a paid call', async () => {
  await fund();
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
  expect(dialog).toHaveAccessibleName('Live Stellar Market Brief settled');
  expect(within(dialog).getByText(/0\.2500000/)).toBeInTheDocument();
  expect(within(dialog).getByText(/Ledger #101/)).toBeInTheDocument();
  expect(within(dialog).getByRole('link', { name: /Verify on Stellar Expert/ })).toHaveAttribute(
    'href',
    expect.stringContaining(`/tx/${hash(1)}`),
  );
  // The status line and banner stay as they were.
  expect(screen.getByTestId('call-status')).toHaveTextContent('Done: Live Stellar Market Brief settled 0.2500000 XLM.');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('a stream opens ONE sheet with the total, only after the last chunk', async () => {
  amount = '0.1000000';
  await fund();
  fireEvent.click(screen.getByRole('button', { name: /Stream/i }));
  const dialog = await screen.findByRole('dialog');
  expect(runs).toBe(3);
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(dialog).toHaveAccessibleName('Live Telemetry Stream settled');
  expect(within(dialog).getByText(/0\.30/)).toBeInTheDocument();
  expect(within(dialog).getByText(/Ledger #103/)).toBeInTheDocument();
  expect(within(dialog).getByRole('link', { name: /Verify/ })).toHaveAttribute(
    'href',
    expect.stringContaining(`/tx/${hash(3)}`),
  );
});

it('the cap-test call that settles opens a sheet named after its label', async () => {
  await fund();
  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveAccessibleName('On-Chain Account Auditor settled');
});

it('a blocked cap call opens no sheet and shows the blocked status', async () => {
  mode = 'blocked';
  await fund();
  fireEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  await screen.findByText(/Policy Guard Blocked/);
  expect(screen.getByTestId('call-status')).toHaveTextContent('Blocked: this call stopped at the spending cap.');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('a failed call opens no sheet', async () => {
  mode = 'fail';
  await fund();
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  await waitFor(() => expect(screen.getByTestId('call-status')).toHaveTextContent(/Failed:/));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps the first trace as "Previous trace" on the Developer tab after a second run', async () => {
  await fund();
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  await screen.findByRole('dialog');
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Developer' }));
  fireEvent.click(screen.getByRole('tab', { name: /HTTP 402 Wire Trace/ }));
  expect(screen.queryByText('Previous trace')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  fireEvent.click(screen.getAllByRole('button', { name: /Run Paid Call/ })[0]);
  await screen.findByRole('dialog');
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Developer' }));
  fireEvent.click(screen.getByRole('tab', { name: /HTTP 402 Wire Trace/ }));
  const prev = screen.getByText('Previous trace').closest('details') as HTMLElement;
  expect(within(prev).getByText('1. run 1')).toBeInTheDocument();
  expect(screen.getByText('1. run 2').closest('details')).toBeNull();
});
