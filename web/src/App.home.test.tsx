import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';

// Fake data only: Testnet, fake keys, mocked fetch. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const baseStatus = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0, active: true, callsCount: 0, updatedAt: '2025-01-01T00:00:00Z',
};
const receipt = {
  status: 'settled', challengeId: 'c', txHash: 'f'.repeat(64), payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 1,
  settledAt: '2026-01-01T10:20:30.000Z',
  explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });

let receipts: unknown[] = [];
let blockedSpent = 0; // spent reported by the server in the blocked response
let capXlm = 0.5; // per-call cap the mocked agent is provisioned with

beforeEach(() => {
  receipts = [];
  blockedSpent = 0;
  capXlm = 0.5;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '10000', explorerUrl: 'https://stellar.expert/x', policy: { ...policy, maxPerCallXlm: capXlm } });
      if (u.includes('/run')) {
        const body = JSON.parse(String(init?.body));
        if (body.endpoint === '/api/ai/deep-audit')
          return json({ status: 'policy_blocked', reason: 'Per-call cap exceeded', policy: { ...policy, maxPerCallXlm: capXlm, spentXlm: blockedSpent } });
        receipts = [receipt];
        return json({ status: 'settled', data: { content: 'hi' }, receipt, policy: { ...policy, maxPerCallXlm: capXlm } });
      }
      return json({ ...baseStatus, receipts });
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

const chip = () => screen.getByTestId('next-chip');
const primary = () => screen.getByTestId('next-primary');

async function start() {
  render(<App />);
  await act(async () => {});
}
async function fundFromHome() {
  await start();
  fireEvent.click(primary());
  await screen.findByText(/Funded real Stellar Testnet agent/);
}
async function paidCallFromHome() {
  await fundFromHome();
  fireEvent.click(primary());
  await screen.findByText(/settled 0.2500000 XLM/);
}

it('(a) before funding: Step 1 of 4, the primary button funds the agent', async () => {
  await start();
  expect(chip()).toHaveTextContent('Step 1 of 4');
  expect(screen.getByText('Not funded')).toBeInTheDocument();
  expect(screen.getByText('NOT FUNDED')).toBeInTheDocument();
  // The wallet row keeps the locked fund button.
  expect(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i })).toBeEnabled();
  expect(primary()).toHaveTextContent(/fund/i);

  fireEvent.click(primary());
  await screen.findByText(/Funded real Stellar Testnet agent/);
  expect(screen.getByText('Funded')).toBeInTheDocument();
  expect(screen.getByText('TESTNET LIVE')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /GAAAAA\.\.\.AAAAAA/ })).toHaveAttribute(
    'href',
    `https://stellar.expert/explorer/testnet/account/${AGENT_KEY}`
  );
  expect(screen.queryByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i })).not.toBeInTheDocument();
  expect(chip()).toHaveTextContent('Step 2 of 4');
});

it('(b) step 2 primary runs the paid call and advances to Step 3 of 4', async () => {
  await fundFromHome();
  expect(primary()).toHaveTextContent(/paid call/i);
  fireEvent.click(primary());
  await screen.findByText(/settled 0.2500000 XLM/);
  expect(chip()).toHaveTextContent('Step 3 of 4');
  const calls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/run'));
  expect(JSON.parse(String(calls[0][1].body)).endpoint).toBe('/api/ai/analyze');
});

it('(c) step 3 primary runs the over-cap call; blocked box is red; Step 4 of 4, Last step', async () => {
  await paidCallFromHome();
  expect(screen.getByTestId('next-status')).not.toHaveClass('next-status--bad');
  fireEvent.click(primary());
  await screen.findByText(/Policy Guard Blocked/);
  const box = screen.getByTestId('next-status');
  expect(box).toHaveClass('next-status--bad');
  expect(box).toHaveTextContent('Blocked before signing. 0.80 XLM is over your 0.50 XLM cap. No money moved.');
  expect(chip()).toHaveTextContent('Step 4 of 4');
  expect(screen.getByTestId('next-footnote')).toHaveTextContent('Last step');
  const calls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/run'));
  expect(JSON.parse(String(calls[1][1].body)).endpoint).toBe('/api/ai/deep-audit');
});

it('blocked box with money spent does not claim no money moved and states the spent amount', async () => {
  blockedSpent = 0.05;
  await paidCallFromHome();
  fireEvent.click(primary());
  await screen.findByText(/Policy Guard Blocked/);
  const box = screen.getByTestId('next-status');
  expect(box).toHaveClass('next-status--bad');
  expect(box.textContent).not.toMatch(/No money moved/i);
  expect(box).toHaveTextContent('Blocked by the cap. 0.05 XLM was spent by this call.');
});

it('blocked box shows the agent\'s real per-call cap, not a fixed number', async () => {
  capXlm = 0.2;
  await paidCallFromHome();
  fireEvent.click(primary());
  await screen.findByText(/Policy Guard Blocked/);
  expect(screen.getByTestId('next-status')).toHaveTextContent(
    'Blocked before signing. 0.80 XLM is over your 0.20 XLM cap. No money moved.',
  );
});

it('blocked box text has no ellipsis character (the sentence must be fully visible)', async () => {
  await paidCallFromHome();
  fireEvent.click(primary());
  await screen.findByText(/Policy Guard Blocked/);
  const text = screen.getByTestId('next-status').textContent ?? '';
  expect(text).not.toMatch(/\u2026|\.\.\./);
});

it('footnotes name the next step and step 4 primary opens the newest receipt link', async () => {
  await fundFromHome();
  expect(screen.getByTestId('next-footnote')).toHaveTextContent('Next: Test the cap');
  fireEvent.click(primary());
  await screen.findByText(/settled 0.2500000 XLM/);
  expect(screen.getByTestId('next-footnote')).toHaveTextContent('Next: Verify on Stellar Expert');
  fireEvent.click(primary());
  await screen.findByText(/Policy Guard Blocked/);
  await waitFor(() =>
    expect(primary()).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${'f'.repeat(64)}`)
  );
  expect(primary()).toHaveAttribute('target', '_blank');
});

it('(d) Latest receipt row appears after a settled call and opens the Activity tab', async () => {
  await start();
  expect(screen.getByTestId('latest-receipt')).toHaveTextContent(/No settled receipts yet/);
  fireEvent.click(primary());
  await screen.findByText(/Funded real Stellar Testnet agent/);
  fireEvent.click(primary());
  await screen.findByText(/settled 0.2500000 XLM/);
  const row = await screen.findByRole('button', { name: /Latest receipt/ });
  expect(row).toHaveTextContent('ffffff...ffffff');
  expect(row).toHaveTextContent('0.2500000 XLM');
  fireEvent.click(row);
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(within(nav).getByRole('button', { name: 'Activity' })).toHaveAttribute('aria-current', 'page');
  expect(within(nav).getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current');
});

it('(g) four progress bars, exactly one current, a done bar after funding', async () => {
  await start();
  expect(document.querySelectorAll('.step-bar')).toHaveLength(4);
  expect(document.querySelectorAll('.step-bar--current')).toHaveLength(1);
  expect(document.querySelectorAll('.step-bar--done')).toHaveLength(0);
  fireEvent.click(primary());
  await screen.findByText(/Funded real Stellar Testnet agent/);
  expect(document.querySelectorAll('.step-bar')).toHaveLength(4);
  expect(document.querySelectorAll('.step-bar--current')).toHaveLength(1);
  expect(document.querySelectorAll('.step-bar--done')).toHaveLength(1);
  expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
});

it('the About this demo text stays in the DOM inside a collapsed details', async () => {
  await start();
  const summary = screen.getByText('About this demo');
  const details = summary.closest('details');
  expect(details).not.toBeNull();
  expect(details).not.toHaveAttribute('open');
  expect(within(details as HTMLElement).getByText(/lets an AI agent pay for API calls/)).toBeInTheDocument();
});
