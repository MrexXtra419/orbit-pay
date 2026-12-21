import { act, fireEvent, render, screen, within } from '@testing-library/react';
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
const receipt = {
  status: 'settled', challengeId: 'c', txHash: 'f'.repeat(64), payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 1, settledAt: 'x',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.endsWith('/policy')) {
        const body = JSON.parse(String(init?.body));
        return json({ policy: { ...policy, maxPerCallXlm: body.maxPerCallXlm } });
      }
      if (u.includes('/run')) return json({ status: 'settled', data: { content: 'hi' }, receipt, policy });
      return json(status);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

async function fundAndOpenRun() {
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
}

const rows = () => screen.getByTestId('call-rows');
const rowFor = (name: string) => within(rows()).getByText(name).closest('.call-row') as HTMLElement;

it('(e) with a 0.50 cap only the 0.80 row says Over the cap; raising the cap removes it', async () => {
  await fundAndOpenRun();
  expect(within(rows()).getAllByText('Over the cap')).toHaveLength(1);
  expect(within(rowFor('On-Chain Account Auditor')).getByText('Over the cap')).toBeInTheDocument();
  expect(within(rowFor('Live Stellar Market Brief')).queryByText('Over the cap')).not.toBeInTheDocument();
  expect(within(rowFor('Live Telemetry Stream')).queryByText('Over the cap')).not.toBeInTheDocument();
  expect(within(rowFor('On-Chain Account Auditor')).getByText('0.80 XLM')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Caps' }));
  fireEvent.change(screen.getByLabelText('Max Per Call (XLM)'), { target: { value: '1.00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Update Caps' }));
  await screen.findByText('Spending-cap policy updated.');
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  expect(within(rows()).queryByText('Over the cap')).not.toBeInTheDocument();
});

it('no Over the cap chip before the wallet is funded', async () => {
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  expect(within(rows()).queryByText('Over the cap')).not.toBeInTheDocument();
});

it('(f) the call status line directly follows the call rows container', async () => {
  await fundAndOpenRun();
  expect(rows().nextElementSibling).toBe(screen.getByTestId('call-status'));
});

it('every run button keeps its locked accessible name and is at least a 44px target class', async () => {
  await fundAndOpenRun();
  for (const name of [/Run Paid Call/, /Start Live Stream/, /Run Audit \/ Test Cap/]) {
    const btn = within(rows()).getByRole('button', { name });
    expect(btn).toBeEnabled();
    expect(btn).toHaveClass('run-btn');
  }
});

it('audit options keep the address input and the data-source select', async () => {
  await fundAndOpenRun();
  expect(screen.getByLabelText('Stellar address to audit')).toHaveValue(AGENT_KEY);
  expect(screen.getByLabelText('Target network')).toHaveValue('stellar:testnet');
});
